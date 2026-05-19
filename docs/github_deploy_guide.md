# GitHub Pages 部署指引

## 整体目标

把插件的前端页面（taskpane.html、taskpane.css、manifest.xml 等）部署到 GitHub Pages 上，让 Excel 通过 HTTPS 加载这些文件。

***

## 第一步：在 GitHub 上创建仓库

1. 浏览器打开 <https://github.com，登录你的账号>
2. 点击右上角 **"+"** → **"New repository"**
3. 填写：
   - **Repository name**：`config-addin`（或任意你喜欢的名字）
   - **Description**：（可留空）
   - **Public / Private**：**必须选 Public**（GitHub Pages 免费版仅支持公开仓库，或使用 GitHub Pro）
   - 取消勾选 "Add a README file"（稍后手动添加）
4. 点击 **"Create repository"**

***

## 第二步：构建项目 + 运行 deploy.bat

1. 在本地运行 `build.bat`，确保构建成功
2. 编辑 `publish\scripts\deploy_settings.ini`，填写你的 GitHub Pages 地址：
   ```ini
   GitPagesUrl=https://your-username.github.io/config-addin
   ```
   （将 `your-username` 和 `config-addin` 替换为你的 GitHub 用户名和仓库名）
3. 双击运行 `publish\scripts\deploy.bat`，脚本会：
   - 读取 `GitPagesUrl`
   - 验证 URL 合法性
   - 复制 `publish/wwwroot/` → `publish/wwwroot_gitee/`
   - **自动**将 manifest.xml 中的所有 `https://localhost:5001/` 替换为 `GitPagesUrl`
   - **自动**将 `AppDomain` 替换为正确的域名
   - 显示要上传的文件列表

***

## 第三步：推送到 GitHub

### 方式 A：使用 Git 命令行（推荐）

1. 安装 Git：<https://git-scm.com/downloads>
2. 打开命令提示符（cmd）或 PowerShell
3. 进入 `wwwroot_gitee` 目录：
   ```
   cd x:\...\publish\wwwroot_gitee
   ```
4. 初始化 Git 仓库：
   ```
   git init
   git checkout -b gh-pages
   git add .
   git commit -m "初始版本"
   ```
5. 关联 GitHub 仓库（网址替换为你在第一步创建的仓库地址）：
   ```
   git remote add origin https://github.com/你的用户名/config-addin.git
   ```
6. 推送代码：
   ```
   git push -u origin gh-pages
   ```

> 💡 **为什么用** **`gh-pages`** **分支？** GitHub Pages 支持从 `gh-pages` 分支直接部署，不会和 `main` 分支的代码混淆。

### 方式 B：手动上传（适合不熟悉命令行的用户）

1. 在浏览器打开 GitHub 仓库页面
2. 点击 **"Add file"** → **"Upload files"**
3. 把 `publish\wwwroot_gitee\` 下的所有文件和文件夹拖拽进去
4. 在 "Commit message" 输入框填写说明
5. 确保 **"Commit directly to the** **`main`** **branch"** 选中
6. 点击 **"Commit changes"**

***

## 第四步：开启 GitHub Pages

1. 在 GitHub 仓库页面，点击顶部 **"Settings"**
2. 左侧菜单找到 **"Pages"**（在 "Code and automation" 分类下）
3. 在 "Build and deployment" 区域：
   - **Source**：选择 **"Deploy from a branch"**
   - **Branch**：选择 `gh-pages`，目录选 `/ (root)`（如果用方式 A）
   - 或者选择 `main`，目录选 `/ (root)`（如果用方式 B）
4. 点击 **"Save"**
5. 等待 30 秒到 1 分钟，页面顶部会出现：
   ```
   Your site is live at https://your-username.github.io/config-addin/
   ```
6. 如果没出现，点击 **"Actions"** 标签页查看部署进度

***

## 第五步：验证部署

1. 浏览器打开以下地址，应该能看到内容：
   - `https://your-username.github.io/config-addin/manifest.xml`（XML 内容）
   - `https://your-username.github.io/config-addin/taskpane.html`（空白页面，无报错即可）
   - `https://your-username.github.io/config-addin/assets/icon-32.png`（图标图片）
2. 如果某个文件返回 404：
   - 检查 GitHub 仓库中该文件是否在正确分支上
   - 检查文件名大小写（GitHub Pages 区分大小写）
   - 检查 Pages 设置中的分支和目录是否正确
   - 打开 Actions 查看部署日志是否有错误

***

## 第六步：本机测试

1. 运行 `publish\scripts\start.bat`
2. 提示选择模式时，按 Enter 确认 "Git Pages"（使用第二步已配置的 GitPagesUrl）
3. 脚本会将注册表写入 URL 模式
4. 完全关闭 Excel → 重新打开 → 开发工具 → 加载项 → 共享文件夹

***

## 日后更新前端

每次修改了前端代码后：

1. 运行 `build.bat`
2. 运行 `deploy.bat`（重新生成 `wwwroot_gitee`）
3. 进入 `wwwroot_gitee` 目录，提交并推送：
   ```
   cd publish\wwwroot_gitee
   git add . && git commit -m "更新说明" && git push
   ```
4. GitHub Pages 会自动重新部署（在 Actions 中查看进度，通常 1 分钟内完成）

***

## 常见问题

### Q: GitHub Pages 地址是什么格式？

`https://<用户名>.github.io/<仓库名>/`

例如用户名是 `my-company`，仓库名是 `config-addin`，则地址是 `https://my-company.github.io/config-addin/`。

### Q: 私有仓库能用 GitHub Pages 吗？

GitHub Pages 免费版仅支持**公开仓库**（Public）。GitHub Pro / Team / Enterprise 支持私有仓库。

### Q: manifest.xml 中的 SourceLocation 用了 GitHub Pages 地址，RPC 调用还能用吗？

能。manifest 只决定页面从哪里加载，页面中的 JavaScript fetch 目标仍然是 `https://localhost:5001/api/rpc`（后端在本地），不受 manifest 影响。

### Q: `wwwroot_gitee` 目录会影响 NAS 部署吗？

不会。`wwwroot_gitee` 是 `wwwroot` 的独立副本，NAS 模式使用的 `wwwroot` 完全不受影响，两者互不干扰。

### Q: NAS 模式和 GitHub Pages 模式可以切换吗？

可以。`start.bat` 启动时会让你选模式，`deploy_settings.ini` 中的 `Mode=` 字段控制默认值。
