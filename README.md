# 🍅 Tomato Home

[![Build & Push Image](https://github.com/cctomato03/TomatoHome/actions/workflows/docker.yml/badge.svg?branch=main)](https://github.com/cctomato03/TomatoHome/actions/workflows/docker.yml)
[![Image](https://img.shields.io/badge/image-registry.cctomato.com%2Ftomato%2Fhome%3Alatest-2496ED?logo=docker&logoColor=white)](https://registry.cctomato.com/v2/tomato/home/tags/list)

一个自用的浏览器起始页 —— 类似 iCloud 云空间首页的观感:高斯模糊背景、居中的快捷入口网格、顶部 Chrome 风格书签栏。
所有数据(快捷入口、书签、背景图、抓下来的图标)都存在一个 SQLite 数据库文件 + 一个数据目录里,用 Docker 一条命令就能部署。

```
┌────────────────────────────────────────────────────────┐
│ 🍅 Tomato Home   常用 ▾  工具 ▾  摸鱼 ▾  MDN      ✎  ⚙ │  ← 毛玻璃书签栏
├────────────────────────────────────────────────────────┤
│                                                        │
│                     19:42:07                           │  ← 时间(实时到秒)/ 日期
│                   11月20日 · 星期四                     │
│                                                        │
│              ⬜     ⬜     ⬜     ⬜                    │  ← 快捷入口(自定义 logo)
│            GitHub  哔哩   知乎   YouTube               │
│                                                        │
│              ⬜     ⬜     ⬜     ⬜                    │
│             Notion  GPT   微博   Gmail                 │
└────────────────────────────────────────────────────────┘
```

## 功能

- **毛玻璃背景**:上传自己的图片或用内置的 5 张渐变背景,模糊度 / 暗度 / 饱和度三档滑块实时预览
- **快捷入口网格**:自定义高清 logo(上传图片、粘贴链接、或一键抓取网站图标)+ 名称 + 底色;编辑模式下可拖拽排序
- **Chrome 风格书签栏**:书签 + 无限层文件夹,文件夹用弹出面板展开,支持在任意层级新增;编辑模式下可拖动排序
- **整站密码保护**:打开首页先登录(密码由环境变量 `PASSWORD` 指定),登录一次 **30 天**内免输;进入编辑模式不再二次验证
- **导入 Chrome 书签**:直接把「书签管理器 → 导出书签」得到的 HTML 拖进来,文件夹层级和图标都能保留
- **一键备份**:导出 / 导入 JSON,整个 `data` 目录也可以直接打包
- **深色 / 浅色**两种毛玻璃配色、图标三档大小、是否显示时间(时间精确到秒,自动走动)、是否新标签页打开
- 纯原生前端,零构建步骤;后端只有 `express` + `multer` 两个依赖,数据库用 Node 24 内置的 `node:sqlite`

## 快速开始(Docker)

```bash
# 1. 准备一个数据目录
mkdir -p data

# 2. 改掉默认密码后启动
PASSWORD='your-strong-password' docker compose up -d --build
```

打开 <http://localhost:8080> 即可。

> Windows PowerShell 里环境变量写法不同:`$env:PASSWORD='your-strong-password'; docker compose up -d --build`
> 也可以直接改 `docker-compose.yml` 里的默认值,或写一个 `.env` 文件(内容为 `PASSWORD=xxx`)。

或者不用 compose:

```bash
docker build -t tomato-home:latest .
docker run -d --name tomato-home \
  -p 8080:3000 \
  -e PASSWORD='your-strong-password' \
  -v "$PWD/data:/data" \
  --restart unless-stopped \
  tomato-home:latest
```

首次启动会自动建库,并放几个示例快捷入口和书签,方便先看效果 —— 在编辑模式里删掉换成自己的就好。

### 直接用构建好的镜像

每次 `git push` 都会由 GitHub Actions 构建并推送镜像(公共仓库,无需登录):

```bash
docker pull registry.cctomato.com/tomato/home:latest
docker run -d --name tomato-home \
  -p 8080:3000 \
  -e PASSWORD='your-strong-password' \
  -v "$PWD/data:/data" \
  --restart unless-stopped \
  registry.cctomato.com/tomato/home:latest
```

镜像同时提供 `linux/amd64` 与 `linux/arm64`;每次构建还会额外打一个 `sha-<commit>` 标签方便回滚。

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PASSWORD` | `tomato` | **访问密码**,整站登录用。公网部署务必修改,不设置会看到启动警告 |
| `SESSION_SECRET` | `tomato-home` | 会话 Cookie 的签名盐,换掉会让已登录的设备失效(可选) |
| `PORT` | `3000` | 容器内监听端口 |
| `HOST` | `0.0.0.0` | 监听地址 |
| `DATA_DIR` | `/data`(容器内) | 数据库与图片的存放目录 |

## 数据保存在哪

`DATA_DIR`(容器里是 `/data`,compose 映射到 `./data`)就是全部数据:

```
data/
├── home.db          # SQLite:设置、快捷入口、书签
├── home.db-wal      # SQLite WAL 日志(正常现象)
├── uploads/         # 上传的背景图等
└── icons/           # 上传的 logo / 自动抓取的网站图标
```

- **备份**:停容器后直接打包 `data` 目录;或用设置面板里的「导出备份」生成 JSON(不含图片文件)。
- **迁移**:把 `data` 目录拷到新机器,挂载到同一个路径即可。
- 换背景图时,上一张上传的图片会自动清理,目录不会越滚越大。

## 使用方法

1. **登录**:打开首页会先跳到登录页,输入 `PASSWORD` 环境变量的值;之后 30 天内在这台设备上免输(换浏览器/清除 Cookie 需要重新登录)
2. 登录后点右下角 **✎** 按钮进入编辑模式(不再二次验证)
3. **加/改快捷入口**:点网格末尾的虚线「添加」;每个图标的右上角有编辑 / 删除按钮;拖动图标可以排序
4. **图标**:可以上传 PNG/SVG(推荐 256×256 以上、透明底)、粘贴图片地址,或点「自动获取」让服务端去抓站点的 favicon / apple-touch-icon 并缓存到 `icons/`
5. **书签栏**:点文件夹会弹出面板列出里面的书签,子文件夹在桌面端向右展开、手机端缩进铺开;编辑模式下书签栏右侧出现「书签」「文件夹」两个按钮,面板底部也能继续新建子项
6. **编辑书签**:编辑模式下点书签栏里的书签直接改它(对话框里有删除按钮);点文件夹则打开面板,面板顶部是「编辑「文件夹名」」,每一行右侧也有编辑/删除小按钮
7. **背景**:右下角 **⚙** → 背景区可选内置图、粘贴图片地址、上传图片或直接用纯色,再用滑块微调
8. **导入 Chrome 书签**:Chrome 打开 `chrome://bookmarks` → 右上角 ⋮ → 导出书签 → 在设置里「导入 Chrome 书签」选中该 HTML;勾选「导入前清空现有书签」则整体替换
9. **退出登录**:设置面板最底部的「退出登录」会清除这台设备上的会话

## 本地开发(不用 Docker)

需要 Node.js **22.5 以上**(用到内置的 `node:sqlite`)。

```bash
npm install
PASSWORD=dev123 npm start        # 或 npm run dev 自动重启
# 打开 http://localhost:3000,数据落在 ./data
```

> ⚠️ 本地开发默认也用 `./data`,和 compose 挂载的是同一个目录。**容器跑着的时候不要再起本地服务**,
> 否则 SQLite 数据库文件会被两个进程同时占用,容器里会报 `disk I/O error`。
> 想同时跑,给本地开发换个目录:`DATA_DIR=./data-dev PASSWORD=dev123 npm start`。

`tools/` 里是开发时用的脚本,普通使用完全用不到:

- `make-backgrounds.py` 重新生成内置渐变背景图(需要 Pillow)
- `smoke.mjs` 接口冒烟测试
- `ui-test.mjs`、`ui-test2.mjs`、`menu-test.mjs`、`nested-menu-test.mjs`、`bar-edit-test.mjs`、`drag-test.mjs`、`layout-test.mjs`、`drawer-test.mjs`、`clock-style-test.mjs`、`clock-align-test.mjs` 用本机 Chrome 跑的界面测试(`npm i -D puppeteer-core`;对容器跑时用 `BASE=http://127.0.0.1:8080 PW=tomato node tools/menu-test.mjs`)

## 项目结构

```
├── src/
│   ├── server.js          # Express 应用 + 所有 REST 接口
│   ├── db.js              # SQLite 建表、设置项校验、示例数据
│   ├── auth.js            # 30 天会话 Cookie、密码校验、登录限速
│   ├── favicon.js         # 抓取并缓存网站图标
│   └── chrome-import.js   # Netscape 书签 HTML 解析
├── public/
│   ├── index.html         # 单页
│   ├── login.html         # 登录页(未登录时整站都会被送到这里)
│   ├── css/{style,login}.css
│   ├── js/{api,store,ui,app,login}.js
│   └── assets/bg/         # 内置背景图
├── docker/entrypoint.sh   # 修正数据目录权限后降权运行
├── .github/workflows/     # CI:push 即构建并推送镜像
├── Dockerfile
└── docker-compose.yml
```

## 持续集成(GitHub Actions)

`.github/workflows/docker.yml`:**每次 push 到任意分支 / 打 tag** 都会触发一次构建并推送镜像。

流程:
1. `check` —— 用 Node 24 对 `src/*.js` 和 `public/js/*.js` 跑 `node --check`
2. `build` —— Buildx 构建 `linux/amd64` + `linux/arm64`,推送到 `registry.cctomato.com/tomato/home`
   - 标签:`latest`、`sha-<commit短哈希>`,打 `v1.2.3` 这类 tag 时额外生成版本号标签
   - 使用 GitHub Actions 缓存(`type=gha`)加速二次构建
   - 仓库公开、无需鉴权,所以工作流里**没有** `docker login`

想让某个分支不推 `latest` 之类,改 `docker/metadata-action` 的 `tags` 规则即可。

## 安全提示

- **整站需要登录**:打开首页先跳登录页,未登录时读接口和页面都不开放;登录后 30 天内免输
- 密码以恒定时间比较,登录失败 10 分钟内最多 8 次;会话 Cookie 是 **HttpOnly** 的,前端脚本读不到,防 XSS 偷会话
- 反向代理(Nginx / Caddy / Traefik)后面记得加 HTTPS,否则密码是明文传输
- `PASSWORD` 建议用 `openssl rand -base64 24` 之类的随机串;改密码后所有已登录的浏览器需要重新解锁

## 常见问题

**容器起不来,日志说没有写权限?**
bind mount 的目录属主不是 uid 1000。入口脚本会尝试 `chown` 成 `node` 用户;若宿主机限制了,先执行 `sudo chown -R 1000:1000 ./data`。

**「自动获取图标」失败?**
说明站点没提供 favicon / apple-touch-icon,或容器没有外网出口。改成上传图片或在图标地址里填一个图片链接即可。

**首页加载很慢?**
背景图是 `data/uploads` 或 `public/assets/bg` 里的原图。上传 4K 大图会拖慢首屏,建议压到 1920px 宽、300KB 以内。

**想调整书签栏顺序?**
进入编辑模式后直接拖动书签 / 文件夹即可(同一层级内),松手自动保存。快捷入口图标同理,拖到目标位置就会重新排序。
