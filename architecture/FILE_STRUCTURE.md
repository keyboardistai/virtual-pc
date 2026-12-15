# File structure

```text
virtual-pc/
├── index.html
├── README.md
├── package.json
├── architecture/
├── docs/
├── scripts/
├── .github/workflows/
│   ├── validate.yml
│   └── windows-native-build.yml
└── native/
    └── chatgpt-cpp/
        ├── ChatGPTcpp.sln
        ├── ChatGPTcpp.vcxproj
        ├── src/main.cpp
        ├── resources/app.manifest
        ├── tests/validate_project.py
        ├── build.ps1
        └── README.md
```

The browser frontend remains dependency-free and self-contained. The native Windows target is an independent optional project with its own toolchain and runtime.
