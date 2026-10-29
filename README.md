# SelfWeb · 交互实验

无需安装依赖的静态多页面项目，包含统一主页和两个交互模拟器：

- 薄层色谱 TLC：调整展开剂、点样参数，观察分离过程与 Rf。
- 磁力搅拌：调整转速和播放速度，观察多稳态切换。

模拟结果用于演示模型，不替代真实实验测量。

## 本地使用

直接打开 index.html，或使用 Node.js 18+ 运行 `npm start`，访问终端输出的地址（默认端口 8765）。无需 npm install 或构建。

运行 `npm run check` 检查脚本语法、静态引用和项目入口。此检查不替代浏览器交互验证。

## 目录

- index.html、TLC.html、STIR.html：页面入口。
- pages/：各页面独立的样式与业务逻辑。
- shared/：公共主题、导航及项目清单。
- scripts/：本地服务与检查工具。

项目清单集中在 shared/projects.js，主页和导航共用。

## 部署

所有页面使用相对资源路径，可作为静态文件部署到 GitHub Pages 等静态托管服务，无需后端或构建步骤。上传项目根目录的文件及 pages、shared 子目录即可；scripts 和 package.json 用于本地开发。
