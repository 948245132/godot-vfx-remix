# Contributing to Godot VFX Remix

感谢你对 **Godot VFX Remix** 的关注！欢迎提交 Issue、功能建议和 Pull Request。

## 协作流程

1. 点击右上角 **Fork** 将仓库复制到你的账号下。
2. 克隆你的 Fork 仓库并创建功能分支：
   ```bash
   git clone https://github.com/<your-username>/godot-vfx-remix.git
   cd godot-vfx-remix
   git checkout -b feat/your-feature-name
   ```
3. 安装依赖并启动本地开发服务器：
   ```bash
   npm install
   npm run dev
   ```
4. 提交前请确保构建与测试通过：
   ```bash
   npm run build
   npm run test:composer
   ```
   如果修改涉及编译器或 `.gdshader` 生成逻辑，且本地安装了 Godot 4，建议同时运行：
   ```bash
   npm test
   ```
5. 推送分支并在 GitHub 上向主仓库提交 Pull Request，说明改动内容与验证方式。

## 提交注意事项

- 请勿提交本地临时文件、个人绝对路径、`node_modules/`、`dist/` 或 `godot_verify/compiled/` 产物。
- 保持 PR 聚焦单一主题，便于 Code Review。
- 提交的代码将按本仓库的 [Apache License 2.0](./LICENSE) 发布。
