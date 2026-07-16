# jiudian

酒店预订与后台管理系统示例项目。项目基于 React + TypeScript + Vite 构建前端，使用 Express + Prisma + SQLite 提供后端接口，支持酒店浏览、房型库存、订单创建、模拟支付和后台管理能力。

## 功能概览

- 酒店城市、列表、详情浏览
- 按入住/退房日期查询房型实时库存
- 订单草稿校验、下单和模拟支付
- 订单查询
- 后台登录与管理页面基础能力
- Prisma 数据模型、迁移和种子数据

## 技术栈

### 前端

- React
- TypeScript
- Vite
- Tailwind CSS
- React Router
- Lucide React

### 后端

- Node.js
- Express
- TypeScript
- Prisma
- SQLite
- JWT
- bcrypt

## 目录结构

```text
jiudian/
├── server/                 # 后端服务
│   ├── prisma/             # Prisma schema、migration、seed
│   └── src/                # Express 路由、服务和中间件
├── src/                    # 前端源码
│   ├── admin/              # 后台管理页面
│   ├── api/                # 前端 API 客户端
│   ├── App.tsx             # 前台预订应用
│   └── main.tsx            # 应用入口
├── .env.example            # 环境变量示例
├── package.json            # 项目脚本和依赖
└── README.md
```

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 配置环境变量

复制环境变量示例文件：

```bash
cp .env.example .env
```

默认示例配置：

```env
PORT=4000
DATABASE_URL="file:./dev.db"
JWT_SECRET="replace-this-with-a-long-random-secret"
ADMIN_EMAIL="admin@example.com"
ADMIN_PASSWORD="ChangeMe123!"
```

本地开发可以直接使用默认值；正式环境请修改 `JWT_SECRET` 和管理员密码。

### 3. 初始化数据库

```bash
npm run db:migrate
npm run db:seed
```

### 4. 启动后端

```bash
npm run server:dev
```

后端默认地址：

```text
http://localhost:4000
```

健康检查：

```text
http://localhost:4000/api/health
```

### 5. 启动前端

另开一个终端执行：

```bash
npm run dev
```

前端默认地址通常为：

```text
http://localhost:5173
```

如果端口被占用，请以 Vite 终端输出为准。

## 后台登录

后台登录地址：

```text
http://localhost:5173/admin/login
```

默认管理员账号来自 `.env`：

```text
邮箱：admin@example.com
密码：ChangeMe123!
```

## 常用脚本

```bash
# 启动前端开发服务
npm run dev

# 启动后端开发服务
npm run server:dev

# 前端生产构建
npm run build

# 后端类型检查/构建检查
npm run build:server

# Prisma 迁移
npm run db:migrate

# Prisma Client 生成
npm run db:generate

# 填充种子数据
npm run db:seed
```

## API 简介

### 公共接口

- `GET /api/health`：健康检查
- `GET /api/cities`：城市列表
- `GET /api/hotels`：酒店列表，支持 `city`、`checkIn`、`checkOut` 等查询参数
- `GET /api/hotels/:id`：酒店详情，支持 `checkIn`、`checkOut` 查询实时库存
- `POST /api/bookings/draft/validate`：校验订单草稿并计算价格
- `POST /api/bookings`：创建订单
- `POST /api/payments/mock`：模拟支付
- `GET /api/bookings/lookup`：按订单号和手机号查询订单

### 库存说明

房型基础库存保存在 `RoomType.baseStock` 中；实际可售库存保存在 `Inventory` 中。

当传入入住和退房日期时，酒店列表与详情接口会按入住区间查询 `Inventory`，并返回该日期范围内的最小可售库存，确保下单后前端显示的“仅剩 N 间”能够实时变化。

## GitHub 推送

如果已经配置远程仓库：

```bash
git remote add origin https://github.com/wsxdfgj/jiudian.git
git branch -M main
git push -u origin main
```

如果网络无法连接 GitHub，请先确认代理或网络环境可用后再推送。

## 注意事项

- 不要提交 `.env` 文件。
- 不要提交 `node_modules/`。
- 不要提交本地数据库文件，如 `*.db`。
- 首次运行前需要执行数据库迁移和种子数据初始化。
