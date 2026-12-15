#define UNICODE
#define _UNICODE
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <shlobj.h>
#include <wrl.h>
#include <WebView2.h>
#include <filesystem>
#include <string>
#include <algorithm>
#include <cwctype>

using Microsoft::WRL::Callback;
using Microsoft::WRL::ComPtr;

namespace {
constexpr wchar_t kClassName[] = L"ChatGPTCppWindow";
constexpr wchar_t kTitle[] = L"ChatGPT.cpp";
constexpr wchar_t kHome[] = L"https://chatgpt.com/";
constexpr int kSidebar = 232;
constexpr int kToolbar = 72;
enum : int { ID_BACK=101, ID_FORWARD, ID_RELOAD, ID_ADDRESS, ID_NEW,
             ID_CHAT=201, ID_GPTS, ID_LIBRARY, ID_SETTINGS, ID_ABOUT };

HWND g_hwnd{}, g_address{}, g_status{}, g_toolbarButtons[4]{}, g_nav[5]{};
WNDPROC g_addressProc{};
HFONT g_font{}, g_smallFont{};
ComPtr<ICoreWebView2Environment> g_environment;
ComPtr<ICoreWebView2Controller> g_controller;
ComPtr<ICoreWebView2> g_webview;
EventRegistrationToken g_startToken{}, g_doneToken{}, g_sourceToken{};
std::wstring g_statusText=L"Starting WebView2…";

void Status(const std::wstring& s) {
    g_statusText=s;
    if(g_status) InvalidateRect(g_status,nullptr,TRUE);
}
std::wstring AddressText() {
    int n=GetWindowTextLengthW(g_address);
    std::wstring s(static_cast<size_t>(n)+1,L'\0');
    GetWindowTextW(g_address,s.data(),n+1);
    s.resize(static_cast<size_t>(n));
    return s;
}
std::wstring EncodeQuery(const std::wstring& s) {
    int n=WideCharToMultiByte(CP_UTF8,WC_ERR_INVALID_CHARS,s.c_str(),-1,nullptr,0,nullptr,nullptr);
    if(n<=1) return L"";
    std::string u(static_cast<size_t>(n),'\0');
    if(!WideCharToMultiByte(CP_UTF8,WC_ERR_INVALID_CHARS,s.c_str(),-1,u.data(),n,nullptr,nullptr)) return L"";
    u.resize(static_cast<size_t>(n-1));
    const wchar_t hex[]=L"0123456789ABCDEF";
    std::wstring out;
    for(unsigned char c:u) {
        if((c>='a'&&c<='z')||(c>='A'&&c<='Z')||(c>='0'&&c<='9')||c=='-'||c=='_'||c=='.'||c=='~') out.push_back(static_cast<wchar_t>(c));
        else { out.push_back(L'%'); out.push_back(hex[c>>4]); out.push_back(hex[c&15]); }
    }
    return out;
}
std::wstring NormalizeUrl(std::wstring s) {
    auto first=std::find_if_not(s.begin(),s.end(),[](wchar_t c){return iswspace(c)!=0;});
    auto last=std::find_if_not(s.rbegin(),s.rend(),[](wchar_t c){return iswspace(c)!=0;}).base();
    s=first<last?std::wstring(first,last):L"";
    if(s.empty()) return {};
    bool spaces=std::any_of(s.begin(),s.end(),[](wchar_t c){return iswspace(c)!=0;});
    auto p=s.find(L"://");
    if(p==std::wstring::npos) {
        if(spaces) return L"https://www.google.com/search?q="+EncodeQuery(s);
        return L"https://"+s;
    }
    std::wstring scheme=s.substr(0,p);
    std::transform(scheme.begin(),scheme.end(),scheme.begin(),[](wchar_t c){return static_cast<wchar_t>(towlower(c));});
    if(scheme!=L"https"&&scheme!=L"http") return {};
    return s;
}
void Navigate(const std::wstring& raw) {
    if(!g_webview) return;
    auto url=NormalizeUrl(raw);
    if(url.empty()) { Status(L"Only HTTP and HTTPS addresses are supported."); return; }
    HRESULT hr=g_webview->Navigate(url.c_str());
    if(FAILED(hr)) Status(L"Navigation failed. HRESULT: "+std::to_wstring(static_cast<unsigned long>(hr)));
}
void NavigateTo(const wchar_t* url) { if(g_webview) g_webview->Navigate(url); }
void UpdateAddress() {
    if(!g_webview||!g_address) return;
    LPWSTR uri=nullptr;
    if(SUCCEEDED(g_webview->get_Source(&uri))&&uri) { SetWindowTextW(g_address,uri); CoTaskMemFree(uri); }
}
void ResizeWebView() {
    if(!g_controller||!g_hwnd) return;
    RECT r{}; GetClientRect(g_hwnd,&r);
    RECT bounds{kSidebar,kToolbar,std::max(kSidebar+1,r.right),std::max(kToolbar+1,r.bottom)};
    g_controller->put_Bounds(bounds);
}
LRESULT CALLBACK AddressProc(HWND h,UINT m,WPARAM w,LPARAM l) {
    if(m==WM_KEYDOWN&&w==VK_RETURN) { Navigate(AddressText()); return 0; }
    return CallWindowProcW(g_addressProc,h,m,w,l);
}
HWND Button(HWND parent,int id,const wchar_t* label,int x,int y,int width,int height) {
    HWND h=CreateWindowExW(0,L"BUTTON",label,WS_CHILD|WS_VISIBLE|WS_TABSTOP|BS_PUSHBUTTON,
        x,y,width,height,parent,reinterpret_cast<HMENU>(static_cast<INT_PTR>(id)),GetModuleHandleW(nullptr),nullptr);
    if(h) SendMessageW(h,WM_SETFONT,reinterpret_cast<WPARAM>(g_font),TRUE);
    return h;
}
void CreateControls(HWND h) {
    g_font=CreateFontW(16,0,0,0,FW_NORMAL,FALSE,FALSE,FALSE,DEFAULT_CHARSET,OUT_DEFAULT_PRECIS,CLIP_DEFAULT_PRECIS,CLEARTYPE_QUALITY,DEFAULT_PITCH,L"Segoe UI");
    g_smallFont=CreateFontW(12,0,0,0,FW_NORMAL,FALSE,FALSE,FALSE,DEFAULT_CHARSET,OUT_DEFAULT_PRECIS,CLIP_DEFAULT_PRECIS,CLEARTYPE_QUALITY,DEFAULT_PITCH,L"Segoe UI");
    g_toolbarButtons[0]=Button(h,ID_BACK,L"‹",248,14,42,42);
    g_toolbarButtons[1]=Button(h,ID_FORWARD,L"›",296,14,42,42);
    g_toolbarButtons[2]=Button(h,ID_RELOAD,L"↻",344,14,42,42);
    g_address=CreateWindowExW(WS_EX_CLIENTEDGE,L"EDIT",kHome,WS_CHILD|WS_VISIBLE|WS_TABSTOP|ES_AUTOHSCROLL,394,14,430,42,h,reinterpret_cast<HMENU>(ID_ADDRESS),GetModuleHandleW(nullptr),nullptr);
    SendMessageW(g_address,WM_SETFONT,reinterpret_cast<WPARAM>(g_font),TRUE);
    g_toolbarButtons[3]=Button(h,ID_NEW,L"＋  New Chat",0,14,150,42);
    g_nav[0]=Button(h,ID_CHAT,L"▣   ChatGPT",16,106,200,40);
    g_nav[1]=Button(h,ID_GPTS,L"▦   Explore GPTs",16,154,200,40);
    g_nav[2]=Button(h,ID_LIBRARY,L"▤   Library",16,202,200,40);
    g_nav[3]=Button(h,ID_SETTINGS,L"⚙   Settings",16,250,200,40);
    g_nav[4]=Button(h,ID_ABOUT,L"ⓘ   About",16,298,200,40);
    g_status=CreateWindowExW(0,L"STATIC",L"",WS_CHILD|WS_VISIBLE|SS_OWNERDRAW,16,0,200,60,h,nullptr,GetModuleHandleW(nullptr),nullptr);
    SendMessageW(g_status,WM_SETFONT,reinterpret_cast<WPARAM>(g_smallFont),TRUE);
    g_addressProc=reinterpret_cast<WNDPROC>(SetWindowLongPtrW(g_address,GWLP_WNDPROC,reinterpret_cast<LONG_PTR>(AddressProc)));
}
void Layout(HWND h) {
    RECT r{}; GetClientRect(h,&r); int width=r.right, height=r.bottom;
    if(g_toolbarButtons[0]) MoveWindow(g_toolbarButtons[0],kSidebar+16,14,42,42,TRUE);
    if(g_toolbarButtons[1]) MoveWindow(g_toolbarButtons[1],kSidebar+64,14,42,42,TRUE);
    if(g_toolbarButtons[2]) MoveWindow(g_toolbarButtons[2],kSidebar+112,14,42,42,TRUE);
    int newX=std::max(kSidebar+440,width-168);
    if(g_toolbarButtons[3]) MoveWindow(g_toolbarButtons[3],newX,14,150,42,TRUE);
    int addressX=kSidebar+160;
    if(g_address) MoveWindow(g_address,addressX,14,std::max(180,newX-addressX-12),42,TRUE);
    for(int i=0;i<5;++i) if(g_nav[i]) MoveWindow(g_nav[i],16,106+i*48,kSidebar-32,40,TRUE);
    if(g_status) MoveWindow(g_status,16,std::max(kToolbar+16,height-78),kSidebar-32,62,TRUE);
    ResizeWebView();
}
void InitializeWebView(HWND h) {
    PWSTR local=nullptr;
    if(FAILED(SHGetKnownFolderPath(FOLDERID_LocalAppData,KF_FLAG_CREATE,nullptr,&local))||!local) {
        Status(L"Could not locate LocalAppData."); MessageBoxW(h,L"Cannot locate the Windows user profile directory.",kTitle,MB_ICONERROR); return;
    }
    std::filesystem::path profile=std::filesystem::path(local)/L"ChatGPT.cpp"/L"WebView2";
    CoTaskMemFree(local);
    std::error_code ec; std::filesystem::create_directories(profile,ec);
    if(ec) { Status(L"Could not create WebView2 profile."); MessageBoxW(h,L"Cannot create the persistent WebView2 profile directory.",kTitle,MB_ICONERROR); return; }
    Status(L"Initializing Microsoft Edge WebView2…");
    HRESULT hr=CreateCoreWebView2EnvironmentWithOptions(nullptr,profile.c_str(),nullptr,
        Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>(
        [h](HRESULT result,ICoreWebView2Environment* env)->HRESULT {
            if(!IsWindow(h)) return S_OK;
            if(FAILED(result)||!env) { Status(L"WebView2 Runtime unavailable."); MessageBoxW(h,L"Install the Microsoft Edge WebView2 Evergreen Runtime and restart.",kTitle,MB_ICONERROR); return result; }
            g_environment=env;
            return env->CreateCoreWebView2Controller(h,
                Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>(
                [h](HRESULT cr,ICoreWebView2Controller* controller)->HRESULT {
                    if(!IsWindow(h)) { if(controller) controller->Close(); return S_OK; }
                    if(FAILED(cr)||!controller) { Status(L"WebView2 controller creation failed."); return cr; }
                    g_controller=controller;
                    HRESULT get=g_controller->get_CoreWebView2(&g_webview);
                    if(FAILED(get)||!g_webview) { Status(L"Could not acquire WebView2 browser instance."); return get; }
                    ComPtr<ICoreWebView2Settings> settings;
                    if(SUCCEEDED(g_webview->get_Settings(&settings))&&settings) {
                        settings->put_AreDevToolsEnabled(FALSE);
                        settings->put_IsStatusBarEnabled(FALSE);
                        settings->put_AreDefaultContextMenusEnabled(TRUE);
                        settings->put_IsZoomControlEnabled(TRUE);
                    }
                    g_webview->add_NavigationStarting(Callback<ICoreWebView2NavigationStartingEventHandler>(
                        [](ICoreWebView2*,ICoreWebView2NavigationStartingEventArgs*)->HRESULT { Status(L"Connecting to ChatGPT…"); return S_OK; }).Get(),&g_startToken);
                    g_webview->add_NavigationCompleted(Callback<ICoreWebView2NavigationCompletedEventHandler>(
                        [](ICoreWebView2*,ICoreWebView2NavigationCompletedEventArgs* args)->HRESULT {
                            BOOL ok=FALSE; args->get_IsSuccess(&ok); UpdateAddress();
                            Status(ok?L"ChatGPT page loaded. Sign-in is handled by chatgpt.com.":L"Page load failed. Check connectivity and retry."); return S_OK;
                        }).Get(),&g_doneToken);
                    g_webview->add_SourceChanged(Callback<ICoreWebView2SourceChangedEventHandler>(
                        [](ICoreWebView2*,ICoreWebView2SourceChangedEventArgs*)->HRESULT { UpdateAddress(); return S_OK; }).Get(),&g_sourceToken);
                    ResizeWebView(); Status(L"WebView2 ready. Loading ChatGPT…"); NavigateTo(kHome); return S_OK;
                }).Get());
        }).Get());
    if(FAILED(hr)) { Status(L"WebView2 initialization request failed."); MessageBoxW(h,L"Windows rejected WebView2 initialization. Verify the Runtime installation.",kTitle,MB_ICONERROR); }
}
void DrawStatus(const DRAWITEMSTRUCT* d) {
    HBRUSH b=CreateSolidBrush(RGB(31,37,47)); FillRect(d->hDC,&d->rcItem,b); DeleteObject(b);
    SetBkMode(d->hDC,TRANSPARENT); SetTextColor(d->hDC,RGB(220,226,235));
    HFONT old=static_cast<HFONT>(SelectObject(d->hDC,g_smallFont));
    RECT r=d->rcItem; InflateRect(&r,-8,-6); DrawTextW(d->hDC,g_statusText.c_str(),-1,&r,DT_LEFT|DT_WORDBREAK|DT_END_ELLIPSIS);
    SelectObject(d->hDC,old);
}
LRESULT CALLBACK WindowProc(HWND h,UINT m,WPARAM w,LPARAM l) {
    switch(m) {
    case WM_CREATE:
        g_hwnd=h; CreateControls(h); Layout(h); InitializeWebView(h); return 0;
    case WM_SIZE: Layout(h); return 0;
    case WM_GETMINMAXINFO: {
        auto* p=reinterpret_cast<MINMAXINFO*>(l); p->ptMinTrackSize.x=900; p->ptMinTrackSize.y=580; return 0;
    }
    case WM_COMMAND:
        switch(LOWORD(w)) {
        case ID_BACK: if(g_webview){BOOL can=FALSE;g_webview->get_CanGoBack(&can);if(can)g_webview->GoBack();} return 0;
        case ID_FORWARD: if(g_webview){BOOL can=FALSE;g_webview->get_CanGoForward(&can);if(can)g_webview->GoForward();} return 0;
        case ID_RELOAD: if(g_webview)g_webview->Reload(); return 0;
        case ID_NEW: case ID_CHAT: NavigateTo(kHome); return 0;
        case ID_GPTS: NavigateTo(L"https://chatgpt.com/gpts"); return 0;
        case ID_LIBRARY: NavigateTo(L"https://chatgpt.com/library"); return 0;
        case ID_SETTINGS: NavigateTo(L"https://chatgpt.com/#settings"); return 0;
        case ID_ABOUT: MessageBoxW(h,L"ChatGPT.cpp is a native C++17 / WebView2 wrapper. ChatGPT content, sign-in and account features are provided by chatgpt.com.",kTitle,MB_ICONINFORMATION); return 0;
        } return 0;
    case WM_DRAWITEM:
        if(reinterpret_cast<DRAWITEMSTRUCT*>(l)->CtlType==ODT_STATIC) { DrawStatus(reinterpret_cast<DRAWITEMSTRUCT*>(l)); return TRUE; }
        break;
    case WM_CTLCOLORSTATIC: {
        HDC dc=reinterpret_cast<HDC>(w); SetTextColor(dc,RGB(235,239,245)); SetBkColor(dc,RGB(25,30,39));
        static HBRUSH b=CreateSolidBrush(RGB(25,30,39)); return reinterpret_cast<LRESULT>(b);
    }
    case WM_CTLCOLOREDIT: {
        HDC dc=reinterpret_cast<HDC>(w); SetTextColor(dc,RGB(235,239,245)); SetBkColor(dc,RGB(31,37,47));
        static HBRUSH b=CreateSolidBrush(RGB(31,37,47)); return reinterpret_cast<LRESULT>(b);
    }
    case WM_ERASEBKGND: {
        RECT r{}; GetClientRect(h,&r); HBRUSH b=CreateSolidBrush(RGB(17,20,26)); FillRect(reinterpret_cast<HDC>(w),&r,b); DeleteObject(b); return 1;
    }
    case WM_PAINT: {
        PAINTSTRUCT ps{}; HDC dc=BeginPaint(h,&ps); RECT r{}; GetClientRect(h,&r);
        HBRUSH panel=CreateSolidBrush(RGB(25,30,39)); RECT top{0,0,r.right,kToolbar},side{0,kToolbar,kSidebar,r.bottom};
        FillRect(dc,&top,panel); FillRect(dc,&side,panel); DeleteObject(panel);
        HPEN pen=CreatePen(PS_SOLID,1,RGB(49,58,70)); HGDIOBJ old=SelectObject(dc,pen);
        MoveToEx(dc,kSidebar,kToolbar,nullptr); LineTo(dc,kSidebar,r.bottom);
        MoveToEx(dc,0,kToolbar,nullptr); LineTo(dc,r.right,kToolbar); SelectObject(dc,old); DeleteObject(pen);
        SetBkMode(dc,TRANSPARENT); SetTextColor(dc,RGB(237,240,245)); HFONT f=static_cast<HFONT>(SelectObject(dc,g_font));
        RECT title{18,12,220,38}; DrawTextW(dc,L"</>  ChatGPT.cpp",-1,&title,DT_LEFT|DT_VCENTER|DT_SINGLELINE);
        SelectObject(dc,g_smallFont); SetTextColor(dc,RGB(157,166,178)); RECT sub{60,38,224,61};
        DrawTextW(dc,L"Built with C++ & WebView2",-1,&sub,DT_LEFT|DT_VCENTER|DT_SINGLELINE); SelectObject(dc,f);
        EndPaint(h,&ps); return 0;
    }
    case WM_DESTROY:
        g_hwnd=nullptr;
        if(g_webview) { g_webview->remove_NavigationStarting(g_startToken); g_webview->remove_NavigationCompleted(g_doneToken); g_webview->remove_SourceChanged(g_sourceToken); }
        if(g_controller) g_controller->Close();
        g_webview.Reset(); g_controller.Reset(); g_environment.Reset();
        if(g_font)DeleteObject(g_font); if(g_smallFont)DeleteObject(g_smallFont);
        PostQuitMessage(0); return 0;
    }
    return DefWindowProcW(h,m,w,l);
}
}
int WINAPI wWinMain(HINSTANCE instance,HINSTANCE,PWSTR,int show) {
    HRESULT com=CoInitializeEx(nullptr,COINIT_APARTMENTTHREADED);
    if(FAILED(com)&&com!=RPC_E_CHANGED_MODE) { MessageBoxW(nullptr,L"COM initialization failed.",kTitle,MB_ICONERROR); return 1; }
    WNDCLASSEXW wc{}; wc.cbSize=sizeof(wc); wc.style=CS_HREDRAW|CS_VREDRAW; wc.lpfnWndProc=WindowProc;
    wc.hInstance=instance; wc.hCursor=LoadCursorW(nullptr,IDC_ARROW); wc.hIcon=LoadIconW(nullptr,IDI_APPLICATION);
    wc.hbrBackground=CreateSolidBrush(RGB(17,20,26)); wc.lpszClassName=kClassName;
    if(!RegisterClassExW(&wc)) { MessageBoxW(nullptr,L"Window class registration failed.",kTitle,MB_ICONERROR); if(SUCCEEDED(com))CoUninitialize(); return 1; }
    HWND h=CreateWindowExW(0,kClassName,kTitle,WS_OVERLAPPEDWINDOW,CW_USEDEFAULT,CW_USEDEFAULT,1360,900,nullptr,nullptr,instance,nullptr);
    if(!h) { MessageBoxW(nullptr,L"Main window creation failed.",kTitle,MB_ICONERROR); if(SUCCEEDED(com))CoUninitialize(); return 1; }
    ShowWindow(h,show); UpdateWindow(h); MSG msg{};
    while(GetMessageW(&msg,nullptr,0,0)>0) { TranslateMessage(&msg); DispatchMessageW(&msg); }
    if(SUCCEEDED(com))CoUninitialize();
    return static_cast<int>(msg.wParam);
}
