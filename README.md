# dsh-delete-restrict

DSH（DeepSeek Harness）权限预设「删除限制」的执行侧插件。

DSH 的权限预设只是「沙箱模式 + 审批策略」两个旋钮的组合：`read-only`、`workspace-write`、`danger-full-access`。
这套组合表达不了「除删除以外一切照旧，只有删除才问我」。本插件补上最后这一层：

- 会话当前预设为 `delete-restricted` 时，挂 `tools/pre-execute` 瀑布；
- 只有这次调用属于删除类，才返回 `{ kind: "ask" }`，交给 DSH 自带的审批通道；
- 其余调用一律 `next()` 放行，行为与「完全权限」一致，不打扰用户。

## 兼容性

预设与拦截都在 host（DSH 进程）侧，客户端只读同一份预设目录。**dsh-go 手机 App 与 Web / 桌面端都能直接选到「删除限制」**：切到该预设后，dsh-go 里删除文件同样会弹出确认，其它操作照常执行。

## 行为

| 操作 | 完全权限 | 删除限制 |
| --- | --- | --- |
| 读文件、跑命令、写新文件、改文件 | 直接执行 | 直接执行 |
| 跨目录写入 | 直接执行 | 直接执行 |
| 删除文件 / 目录 | 直接执行 | **请求确认** |

预设本身是 `sandbox: danger-full-access` + `approval: ask`：沙箱不拦任何路径，审批只由本插件触发。

## 判定覆盖

- `rm`、`rmdir`、`unlink`、`shred`、`srm`、`truncate`、`mv`
- `find … -delete`
- `git clean`、`git rm`
- `rsync --delete`、`rsync --remove-source-files`
- 脚本里的 `os.remove`、`os.unlink`、`shutil.rmtree`、`unlinkSync`、`rmSync`、`rmdirSync`、`fs.rm`、`fs.unlink`、`fs.rmdir`
- 工具名本身是删除类的调用（`remove`、`delete` 等）

## 已知边界

- `write` / `edit` 覆盖已有文件不算删除，不拦；`> 文件` 截断、`dd of=文件` 覆盖同样不拦。
- 只按命令文本判定，不做沙箱探测。引号里出现 `rm` 这类字面量时会多问一次，宁可多问。
- 判定是启发式的，不是内核级的：自定义二进制、罕见工具链里的删除调用识别不到。

## 安装

```sh
dsh plugin --profile web add github:<your-name>/dsh-delete-restrict
```

然后在 profile 的 `cordis.patch.yml` 里声明预设。注意 `config.presets` 是整表替换，要把内置三项一起写上：

```yaml
- id: permission
  name: "@deepseek-ai/dsh-permission-presets"
  config:
    presets:
      read-only:
        sandbox: read-only
        approval: ask
      workspace-write:
        sandbox: workspace-write
        approval: ask
      delete-restricted:
        sandbox: danger-full-access
        approval: ask
        name: 删除限制
        description: 除删除文件/目录外与完全权限一致，不再询问；删除前请求确认。
      danger-full-access:
        sandbox: danger-full-access
        approval: never
```

声明顺序就是选择器里的顺序：`delete-restricted` 放在 `workspace-write` 与 `danger-full-access` 之间即排在两者中间。
profile 开着 HMR 时改动即时生效，否则重启一次 DSH。

## 原理

- `tools/pre-execute` 是 DSH 工具管线的预执行瀑布（`@deepseek-ai/dsh-tools`）：处理器返回 `{ kind: "ask" }` 即转成审批请求，返回 `next()` 继续下一个处理器。
- 预设匹配读 `ctx.permissionPresets.current(session)`，取不到时回退到扫会话事件里的 `permission/preset`。
- 其它预设下完全透明：不是 `delete-restricted` 就在第一行放行。

## 许可

MIT
