# OSS CLI 工具

一个用于与阿里云对象存储服务(OSS)交互的命令行工具。

## 功能特性

- 创建和管理OSS存储桶(Bucket)
- 上传文件和目录到OSS
- 列出存储桶中的对象
- 删除存储桶中的对象
- 多存储桶管理

## 安装

### 前置条件

确保已安装以下软件：
- Node.js (版本 12 或更高)
- npm (通常随 Node.js 一起安装)

### 安装方式

#### 作为npm包安装（推荐）

```bash
npm install -g oss-cli
```

#### 从源码安装

```bash
# 克隆或下载项目后，在项目目录中运行:
npm install

# 创建全局链接进行测试
npm link
```

## 配置

在使用之前，需要配置OSS凭证。CLI工具支持两种配置方式：

### 方式一：使用配置文件（推荐）

首次运行CLI时，将在您的用户主目录下自动创建 `~/.ossrc` 配置文件。请编辑该文件并填入您的OSS凭证：

```bash
# 编辑配置文件
nano ~/.ossrc
```

配置文件内容如下：
```bash
# OSS CLI Configuration File
# Please replace the following placeholder values with your actual OSS credentials

OSS_ACCESS_KEY_ID=your-access-key-id
OSS_ACCESS_KEY_SECRET=your-access-key-secret
OSS_ENDPOINT=https://oss-cn-hangzhou.aliyuncs.com

# 可选：设置默认上传前缀，用于避免将文件上传到bucket根目录
# 默认值为 oss-cli，仅在使用upload命令且未指定远程路径时生效
DEFAULT_UPLOAD_PREFIX=your-default-prefix
```

### 方式二：使用环境变量

您也可以通过设置环境变量来配置OSS凭证：

```bash
export OSS_ACCESS_KEY_ID='your_access_key_id'
export OSS_ACCESS_KEY_SECRET='your_access_key_secret'
export OSS_ENDPOINT='your_endpoint'  # 例如: https://oss-cn-hangzhou.aliyuncs.com
```

建议将这些环境变量添加到你的 shell 配置文件中（如 `.bashrc`, `.zshrc` 等）。

注意：如果同时配置了环境变量和配置文件，环境变量将优先使用。

## 使用方法

### 查看帮助信息

```bash
oss --help
```

### 使用示例

```bash
# 列出所有存储桶
oss buckets

# 切换所用bucket（会验证bucket是否存在）
oss use bucket_name

# 添加bucket
oss add bucket bucket_name

# 上传当前文件夹到bucket的test/目录
oss upload ./ test/

# 上传指定文件到test目录
oss upload test.js test/

# 上传文件使用默认前缀（默认为oss-cli/）
oss upload test.js
```

### 其他命令

```bash
# 列出存储桶中的对象
oss ls

# 列出指定前缀的对象
oss ls path/to/files/

# 删除对象
oss rm path/to/file.txt
```

### Bucket 管理

CLI工具会将当前选中的bucket保存在配置文件中。当您使用 `oss use bucket_name` 命令时：
1. 工具会先查询bucket列表验证bucket是否存在
2. 如果存在，将该bucket名称保存到配置文件中作为当前使用的bucket
3. 后续的上传等操作都将针对该bucket进行

### 默认上传前缀

当使用 `oss upload` 命令时不指定远程路径时，为了避免将文件直接上传到bucket的根目录，CLI会使用配置文件中的 `DEFAULT_UPLOAD_PREFIX` 配置项作为上传路径。如果未设置该配置项，则默认使用 `oss-cli/` 作为路径。

例如，如果配置文件中设置了 `DEFAULT_UPLOAD_PREFIX=myapp`，那么执行 `oss upload test.js` 会将文件上传到 `myapp/test.js`。

注意：这个功能仅仅是为了避免文件被上传到bucket的根目录，而不是在创建bucket时进行任何设置。

### 日志记录

关键步骤会在终端内有日志输出，同时在 `~/.oss_upload.log` 文件中记录详细日志内容。

## 开发

### 项目结构

```
oss-cli/
├── main.js              # CLI 入口点和核心功能实现
├── package.json         # 项目配置和依赖
└── README.md            # 项目文档
```

### 本地开发

```bash
# 安装依赖
npm install

# 运行 CLI
node main.js --help

# 或者全局链接进行测试
npm link
```

## 发布为npm包

要将此CLI工具发布为npm包，请按照以下步骤操作：

1. 更新package.json中的版本号
2. 登录到npm账户: `npm login`
3. 发布包: `npm publish`

注意：你需要有npm账户并且在npm registry上有发布权限。

## 许可证

MIT