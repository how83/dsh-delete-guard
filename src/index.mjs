/**
 * dsh-delete-restrict
 *
 * 「删除限制」权限预设（sandbox: danger-full-access + approval: ask）的执行侧。
 * 预设本身只是两个旋钮的组合，表达不了“只对删除询问”；本插件补上这一层：
 *
 *   - 会话当前预设为 delete-restricted 时，挂 tools/pre-execute 瀑布；
 *   - 判定该次调用是否删除类（bash 的 rm/rmdir/unlink/shred/mv/find -delete/
 *     git clean / rsync --delete、脚本里的 os.remove/unlink/rmtree，以及删除类工具名）；
 *   - 是则返回 { kind: 'ask', reason }，交给 ctx.approval 走人工确认；
 *   - 否则 next()，与完全权限一致、不打扰用户。
 *
 * 其它预设下完全透明：第一行就 next()。
 */

export const name = 'delete-guard'
export const inject = ['permissionPresets']

/** 本插件生效的预设键（与 profile cordis.patch.yml 中的 presets 键一致）。 */
const PRESET = 'delete-restricted'

const DELETE_TOKENS = new Set(['rm', 'rmdir', 'unlink', 'shred', 'srm', 'truncate', 'mv'])
const DELETE_TOOL_NAMES = new Set(['remove', 'delete', 'ops_remove', 'ops_delete', 'rm', 'rmdir', 'unlink'])
const CODE_DELETE = /(?:os\.remove|os\.unlink|shutil\.rmtree|unlinkSync\b|rmSync\b|rmdirSync\b|fs\.rm\(|fs\.unlink\(|fs\.rmdir\(|removeSync\b)/

function tokensOf(command) {
	return command.split(/[\s;|&()`'"]+/).filter(Boolean)
}

function summarize(command, why) {
	const text = command.replace(/\s+/g, ' ').trim()
	const short = text.length > 110 ? `${text.slice(0, 110)}…` : text
	return `${why}｜${short}`
}

/**
 * 判定一次工具调用是否删除类。
 * @param toolName 工具名。
 * @param args 已解析的工具参数。
 * @returns 命中的说明字符串，或 null（非删除类）。
 */
export function classifyDelete(toolName, args) {
	if (DELETE_TOOL_NAMES.has(toolName)) return '删除类工具'
	if (toolName !== 'bash' && toolName !== 'pwsh') return null
	const raw = args?.command
	if (typeof raw !== 'string' || raw.trim() === '') return null
	const tokens = tokensOf(raw)
	const hit = tokens.find((token) => DELETE_TOKENS.has(token))
	if (hit !== undefined) return summarize(raw, hit)
	if (tokens.includes('-delete') || tokens.includes('--delete') || tokens.includes('--remove-source-files')) {
		return summarize(raw, 'find/rsync 删除')
	}
	for (let index = 1; index < tokens.length; index += 1) {
		if (tokens[index - 1] === 'git' && (tokens[index] === 'clean' || tokens[index] === 'rm')) {
			return summarize(raw, `git ${tokens[index]}`)
		}
	}
	if (CODE_DELETE.test(raw)) return summarize(raw, '脚本删除')
	return null
}

function presetOf(ctx, exec) {
	const session = exec?.agent?.session
	if (session === undefined || session === null) return undefined
	try {
		const value = ctx.permissionPresets?.current(session)
		if (typeof value === 'string') return value
	} catch {
		// 投影还没就绪时回落到会话事件，行为一致。
	}
	const events = session.events
	if (!Array.isArray(events)) return undefined
	for (let index = events.length - 1; index >= 0; index -= 1) {
		const event = events[index]
		if (event?.type === 'permission/preset') return event.data?.preset
	}
	return undefined
}

/**
 * @param ctx cordis 上下文。
 */
export function apply(ctx) {
	ctx.on('tools/pre-execute', async (exec, next) => {
		if (presetOf(ctx, exec) !== PRESET) return next()
		const why = classifyDelete(exec.name, exec.arguments)
		if (why === null) return next()
		return {
			kind: 'ask',
			reason: `「删除限制」预设拦截到删除操作（${why}）。确认后才执行。`,
		}
	})
}
