#!/usr/bin/env node

import fs from "fs";
import path from "path";
import os from "os";
import OSS from "ali-oss";
import yargs from "yargs";
import dayjs from "dayjs";
import { hideBin } from "yargs/helpers";
import chalk from "chalk";

// 日志系统

// 基础日志方法
function _log(level, color, message, ...args) {
  const timestamp = dayjs().format("YYYY-MM-DD HH:mm:ss");
  const levelStr = `[${level.toUpperCase()}]`;
  const logMessage = `[${timestamp}] ${levelStr} ${message}`;

  // 彩色输出到控制台
  console.log(color(logMessage), ...args);

  // 写入日志文件（无颜色）
  const logFile = path.join(os.homedir(), ".oss_upload.log");
  try {
    fs.appendFileSync(logFile, logMessage + "\n", "utf8");
  } catch (error) {
    console.error(`Failed to write to log file: ${error.message}`);
  }
}

// 创建log函数作为默认的info日志
function log(message, ...args) {
  _log("info", chalk.blue, message, ...args);
}

// 为log函数添加不同级别的日志方法
log.debug = function (message, ...args) {
  _log("debug", chalk.gray, message, ...args);
};

log.info = function (message, ...args) {
  _log("info", chalk.blue, message, ...args);
};

log.success = function (message, ...args) {
  _log("success", chalk.green, message, ...args);
};

log.warn = function (message, ...args) {
  _log("warn", chalk.yellow, message, ...args);
};

log.error = function (message, ...args) {
  _log("error", chalk.red, message, ...args);
};

// 检查配置文件
function checkConfigFile() {
  const configPath = path.join(os.homedir(), ".ossrc");
  if (!fs.existsSync(configPath)) {
    // 如果配置文件不存在，创建一个示例配置文件
    const exampleConfig = `# OSS CLI Configuration File
# Please replace the following placeholder values with your actual OSS credentials

OSS_ACCESS_KEY_ID=your-access-key-id
OSS_ACCESS_KEY_SECRET=your-access-key-secret
OSS_ENDPOINT=https://oss-cn-hangzhou.aliyuncs.com
`;
    fs.writeFileSync(configPath, exampleConfig, "utf8");
    log(`Created example configuration file at ${configPath}`);
  }
}

// 读取配置文件
function loadConfig() {
  const configPath = path.join(os.homedir(), ".ossrc");
  if (!fs.existsSync(configPath)) {
    return {};
  }

  try {
    const content = fs.readFileSync(configPath, "utf8");
    const lines = content.split("\n");
    const config = {};

    lines.forEach((line) => {
      // 忽略注释和空行
      if (line.trim() === "" || line.startsWith("#")) {
        return;
      }

      const [key, ...valueParts] = line.split("=");
      if (key && valueParts.length > 0) {
        const value = valueParts.join("=").trim();
        config[key.trim()] = value;
      }
    });

    return config;
  } catch (error) {
    log(`Error reading config file: ${error.message}`);
    return {};
  }
}

// 检查凭证
function checkCredentials() {
  // 首先检查环境变量
  let accessKeyId = process.env.OSS_ACCESS_KEY_ID;
  let accessKeySecret = process.env.OSS_ACCESS_KEY_SECRET;
  let endpoint = process.env.OSS_ENDPOINT;

  // 如果环境变量未设置，尝试从配置文件读取
  if (!accessKeyId || !accessKeySecret || !endpoint) {
    const config = loadConfig();
    accessKeyId = accessKeyId || config.OSS_ACCESS_KEY_ID;
    accessKeySecret = accessKeySecret || config.OSS_ACCESS_KEY_SECRET;
    endpoint = endpoint || config.OSS_ENDPOINT;
  }

  if (!accessKeyId || !accessKeySecret || !endpoint) {
    throw new Error(
      "Missing required credentials. Please set OSS_ACCESS_KEY_ID, OSS_ACCESS_KEY_SECRET, and OSS_ENDPOINT either as environment variables or in ~/.ossrc file."
    );
  }

  return {
    accessKeyId,
    accessKeySecret,
    endpoint,
  };
}

// 保存配置到文件
function saveConfig(config) {
  const configPath = path.join(os.homedir(), ".ossrc");
  let content = "";

  // 读取原始文件内容，保留注释
  if (fs.existsSync(configPath)) {
    const originalContent = fs.readFileSync(configPath, "utf8");
    const lines = originalContent.split("\n");

    lines.forEach((line) => {
      if (line.trim() === "" || line.startsWith("#")) {
        content += line + "\n";
      } else {
        const [key] = line.split("=");
        if (key && config[key.trim()] !== undefined) {
          content += `${key.trim()}=${config[key.trim()]}\n`;
          delete config[key.trim()];
        } else {
          content += line + "\n";
        }
      }
    });
  } else {
    content = `# OSS CLI Configuration File
# Please replace the following placeholder values with your actual OSS credentials

`;
  }

  // 添加剩余的新配置项
  Object.keys(config).forEach((key) => {
    content += `${key}=${config[key]}\n`;
  });

  fs.writeFileSync(configPath, content, "utf8");
}

// OSS客户端
class OSSClient {
  constructor(credentials) {
    this.client = new OSS({
      endpoint: credentials.endpoint,
      accessKeyId: credentials.accessKeyId,
      accessKeySecret: credentials.accessKeySecret,
      bucket: null, // 会在切换bucket时设置
    });
    this.credentials = credentials;
    log(`Initialized OSS client with endpoint: ${credentials.endpoint}`);
  }

  async listBuckets() {
    try {
      const result = await this.client.listBuckets();
      return result.buckets.map(
        (bucket) =>
          `${bucket.name} (create:${dayjs(bucket.creationDate).format(
            "YYYY-MM-DD"
          )})`
      );
    } catch (error) {
      log(`Failed to list buckets: ${error.message}`);
      return [];
    }
  }

  async createBucket(bucketName) {
    log(`Creating bucket: ${bucketName}`);
    try {
      await this.client.putBucket(bucketName);
      log(`Bucket ${bucketName} created successfully`);

      // 更新配置文件，保存当前bucket
      const config = loadConfig();
      config.CURRENT_BUCKET = bucketName;
      saveConfig(config);

      return true;
    } catch (error) {
      throw new Error(
        `Failed to create bucket ${bucketName}: ${error.message}`
      );
    }
  }

  async uploadFile(localPath, bucketName, ossUploadDir) {
    log.info(`Uploading ${localPath} to ${bucketName}/${ossUploadDir}`);

    // 检查本地文件是否存在
    if (!fs.existsSync(localPath)) {
      throw new Error(`Local file does not exist: ${localPath}`);
    }

    try {
      // 设置客户端的bucket
      //this.client.bucket = bucketName;
      this.client.useBucket(bucketName);
      const relativeFileName = path.relative(process.cwd(), localPath);
      //log.info(`Relative file path: ${relativeFileName}`);
      const uploadPath = `${ossUploadDir}${relativeFileName}`;
      //log.info(`Upload path: ${uploadPath}`);
      // 上传文件
      const result = await this.client.put(
        uploadPath,
        fs.createReadStream(localPath)
      );
      log.success(
        `Successfully uploaded 【${localPath}】 to 【${bucketName}/${uploadPath}】 \n`
      );
      return result;
    } catch (error) {
      throw new Error(`Failed to upload 【${localPath}】 to 【${bucketName}/${uploadPath}】 : ${error.message}`);
    }
  }

  async uploadDirectory(localDir, bucketName, ossUploadDir) {
    log.info(
      `Uploading directory ${localDir} to ${bucketName}/${ossUploadDir}`
    );

    if (!fs.existsSync(localDir)) {
      throw new Error(`Local directory does not exist: ${localDir}`);
    }

    const files = getAllFiles(localDir);

    // 设置客户端的bucket
    this.client.useBucket(bucketName);

    log.warn(`Uploading ==> 【${files.length}】 <== files...`);
    for (const file of files) {
      try {
        await this.uploadFile(file, bucketName, ossUploadDir);
      } catch (error) {
        log.error(`Failed to upload ${file}: ${error.message}`);
      }
    }

    log.success(
      `Successfully uploaded directory 【${localDir}】 to 【${bucketName}/${ossUploadDir}】 \n`
    );
  }

  async listObjects(bucketName, prefix = "") {
    log(`Listing objects in ${bucketName} with prefix: ${prefix}`);
    try {
      this.client.useBucket(bucketName);
      const result = await this.client.list({
        prefix: prefix,
      });
      return result.objects || [];
    } catch (error) {
      throw new Error(
        `Failed to list objects in ${bucketName}: ${error.message}`
      );
    }
  }

  async deleteObject(bucketName, objectName) {
    log(`Deleting ${objectName} from ${bucketName}`);
    try {
      this.client.bucket = bucketName;
      await this.client.delete(objectName);
      log(`Successfully deleted ${objectName} from ${bucketName}`);
    } catch (error) {
      throw new Error(
        `Failed to delete ${objectName} from ${bucketName}: ${error.message}`
      );
    }
  }
}

// 获取目录下的所有文件
function getAllFiles(dir) {
  const files = [];

  function walk(currentDir) {
    const items = fs.readdirSync(currentDir);

    for (const item of items) {
      const fullPath = path.join(currentDir, item);
      const stat = fs.statSync(fullPath);

      if (stat.isDirectory()) {
        walk(fullPath);
      } else {
        files.push(fullPath);
      }
    }
  }

  walk(dir);
  const blacklist = [
    "node_modules",
    ".venv",
    ".cache",
    "logs",
    ".git",
    ".idea",
    ".vscode",
    ".DS_Store",
    ".gitignore",
    ".gitkeep",
    ".gitmodules",
  ];
  log.warn(`Start remove blacklist files: ${blacklist.join(", ")}`);
  const filteredFiles = files.filter(
    (file) => !blacklist.some((item) => file.includes(item))
  );
  return filteredFiles;
}

// 读取当前配置
function getCurrentConfig() {
  return loadConfig();
}

// 设置当前使用的bucket
async function setCurrentBucket(bucketName) {
  // 首先验证bucket是否存在
  const credentials = checkCredentials();
  const client = new OSSClient(credentials);
  const buckets = await client.listBuckets();

  // 检查bucket是否存在（只比较名称部分）
  const bucketExists = buckets.some((bucket) => {
    // 如果bucket名称包含日期信息，则只比较前面的部分
    const bucketNamePart = bucket.split(" ")[0];
    return bucketNamePart === bucketName || bucket === bucketName;
  });

  if (!bucketExists) {
    throw new Error(
      `Bucket ${bucketName} does not exist. Available buckets: ${buckets.join(
        ", "
      )}`
    );
  }

  // 更新配置文件，保存当前bucket
  const config = loadConfig();
  config.CURRENT_BUCKET = bucketName;
  saveConfig(config);

  log(`Switched to bucket: ${bucketName}`);
}

// 获取当前bucket
function getCurrentBucket() {
  const config = loadConfig();
  return config.CURRENT_BUCKET;
}

// 主函数
async function main() {
  // 测试日志系统
  log.info("Starting OSS CLI...");
  log.success("Log system initialized successfully");

  // 检查并创建配置文件（如果不存在）
  checkConfigFile();

  const argv = yargs(hideBin(process.argv))
    .usage("Usage: $0 <command> [options]")
    .command(
      "use <bucketName>",
      "Switch to a bucket",
      (yargs) => {
        return yargs.positional("bucketName", {
          describe: "Name of the bucket to use",
          type: "string",
        });
      },
      async (argv) => {
        try {
          setCurrentBucket(argv.bucketName);
          log.success(`Switched to bucket: ${argv.bucketName}`);
        } catch (error) {
          log.error(`Error: ${error.message}`);
          process.exit(1);
        }
      }
    )
    .command(
      "add bucket <bucketName>",
      "Add a new bucket",
      (yargs) => {
        return yargs.positional("bucketName", {
          describe: "Name of the bucket to create",
          type: "string",
        });
      },
      async (argv) => {
        try {
          const credentials = checkCredentials();
          const client = new OSSClient(credentials);
          await client.createBucket(argv.bucketName);
          log.success(`Bucket ${argv.bucketName} created successfully`);
        } catch (error) {
          log.error(`Error: ${error.message}`);
          process.exit(1);
        }
      }
    )
    .command(
      "upload <localPath> [ossUploadDir]",
      "Upload file/directory to current bucket",
      (yargs) => {
        return yargs
          .positional("localPath", {
            describe: "Local file or directory path",
            type: "string",
          })
          .positional("ossUploadDir", {
            describe:
              "ossUploadDir in OSS bucket (default: DEFAULT_UPLOAD_PREFIX from config)",
            type: "string",
          });
      },
      async (argv) => {
        try {
          const credentials = checkCredentials();
          const client = new OSSClient(credentials);

          // 获取当前使用的bucket
          const currentBucket = getCurrentBucket();
          if (!currentBucket) {
            throw new Error(
              'No bucket selected. Use "oss use bucket_name" to select a bucket.'
            );
          }

          // 处理远程路径，默认使用配置文件中的默认上传前缀
          let ossUploadDir = argv.ossUploadDir;
          if (!ossUploadDir) {
            const config = loadConfig();
            ossUploadDir = config.DEFAULT_UPLOAD_PREFIX || "oss-cli";
          }
          // 确保路径以斜杠结尾
          if (!ossUploadDir.endsWith("/")) {
            log.error("Error: ossUploadDir suffix must end with a slash");
            process.exit(1);
          }
          if (ossUploadDir.startsWith("/")) {
            log.error("Error: ossUploadDir prefix must not start with a slash");
            process.exit(1);
          }

          // 判断是上传文件还是目录
          const stat = fs.statSync(argv.localPath);
          if (stat.isDirectory()) {
            await client.uploadDirectory(
              argv.localPath,
              currentBucket,
              ossUploadDir
            );
          } else {
            await client.uploadFile(
              argv.localPath,
              currentBucket,
              ossUploadDir
            );
          }

          log.success("Upload completed successfully");
        } catch (error) {
          log.error(`Error: ${error.message}`);
          process.exit(1);
        }
      }
    )
    .command(
      "ls [prefix]",
      "List objects in current bucket",
      (yargs) => {
        return yargs.positional("prefix", {
          describe: "Prefix to filter objects",
          type: "string",
          default: "",
        });
      },
      async (argv) => {
        try {
          const credentials = checkCredentials();
          const client = new OSSClient(credentials);

          const currentBucket = getCurrentBucket();
          if (!currentBucket) {
            throw new Error(
              'No bucket selected. Use "oss use bucket_name" to select a bucket.'
            );
          }

          const objects = await client.listObjects(currentBucket, argv.prefix);
          log.info(`Objects in bucket "${currentBucket}":`);
          objects.forEach((obj) => {
            log.info(
              `  ${obj.name} (${obj.size} bytes, ${new Date(
                obj.lastModified
              ).toLocaleString()})`
            );
          });
        } catch (error) {
          log.error(`Error: ${error.message}`);
          process.exit(1);
        }
      }
    )
    .command(
      "rm <objectName>",
      "Delete an object from current bucket",
      (yargs) => {
        return yargs.positional("objectName", {
          describe: "Name of the object to delete",
          type: "string",
        });
      },
      async (argv) => {
        try {
          const credentials = checkCredentials();
          const client = new OSSClient(credentials);

          const currentBucket = getCurrentBucket();
          if (!currentBucket) {
            throw new Error(
              'No bucket selected. Use "oss use bucket_name" to select a bucket.'
            );
          }

          await client.deleteObject(currentBucket, argv.objectName);
          log.success(`Object "${argv.objectName}" deleted successfully`);
        } catch (error) {
          log.error(`Error: ${error.message}`);
          process.exit(1);
        }
      }
    )
    .command("buckets", "List all buckets", {}, async () => {
      try {
        const credentials = checkCredentials();
        const client = new OSSClient(credentials);
        const buckets = await client.listBuckets();
        log.info("Available buckets:");
        buckets.forEach((bucket) => {
          log.info(`  ${bucket}`);
        });
      } catch (error) {
        log.error(`Error: ${error.message}`);
        process.exit(1);
      }
    })
    .option("verbose", {
      alias: "v",
      type: "boolean",
      description: "Run with verbose logging",
    })
    .help()
    .alias("help", "h").argv;
}

// 如果直接运行此文件，则执行main函数
import { fileURLToPath } from "url";
import { dirname } from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

if (__filename === process.argv[1]) {
  console.log("Testing direct execution...");
  main().catch((error) => {
    console.log("Error in main function:", error);
    log.error(`Unexpected error: ${error.message}`);
    process.exit(1);
  });
}

export {
  OSSClient,
  log,
  checkCredentials,
  getCurrentBucket,
  setCurrentBucket,
  main,
};
