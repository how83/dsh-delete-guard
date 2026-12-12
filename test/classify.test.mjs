import assert from "node:assert/strict";
import test from "node:test";

import { classifyDelete } from "../src/index.mjs";

test("删除命令命中", () => {
	assert.ok(classifyDelete("bash", { command: "rm -rf /tmp/x" }));
	assert.ok(classifyDelete("bash", { command: "rmdir empty" }));
	assert.ok(classifyDelete("bash", { command: "find . -name '*.tmp' -delete" }));
	assert.ok(classifyDelete("bash", { command: "git clean -fdx" }));
	assert.ok(classifyDelete("bash", { command: "mv a.txt b.txt" }));
	assert.ok(classifyDelete("bash", { command: "python3 -c \"import shutil; shutil.rmtree('x')\"" }));
	assert.ok(classifyDelete("remove", {}));
});

test("普通命令不命中", () => {
	assert.equal(classifyDelete("bash", { command: "ls -la /tmp" }), null);
	assert.equal(classifyDelete("bash", { command: "echo confirm form norm" }), null);
	assert.equal(classifyDelete("bash", { command: "git status" }), null);
	assert.equal(classifyDelete("bash", { command: "curl -o f https://example.com" }), null);
	assert.equal(classifyDelete("write", { path: "a.md" }), null);
});
