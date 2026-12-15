const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('../../native/node_modules/typescript');
const filename = path.resolve(__dirname, '../src/Messenger/ChatPanel.jsx');
const tree = ts.createSourceFile(filename, fs.readFileSync(filename, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
const functions = new Map(); let listenersEffect, layoutEffect;
function visit(node) {
  if (ts.isFunctionDeclaration(node) && node.name) functions.set(node.name.text, node.getText(tree));
  if (ts.isCallExpression(node) && node.arguments[0]) {
    const value = node.arguments[0].getText(tree);
    if (node.expression.getText(tree) === 'useEffect' && value.includes('function onIntent')) listenersEffect = value;
    if (node.expression.getText(tree) === 'useLayoutEffect' && value.includes('const prependOlder')) layoutEffect = value;
  }
  ts.forEachChild(node, visit);
}
visit(tree);
const ref = current => ({ current });
function fixture() {
  let scrollTop = 500, frameId = 0, timerId = 0, observer, older = 0;
  const frames = new Map(), timers = new Map(), listeners = {}, rows = [];
  const el = {
    scrollHeight: 1000, clientHeight: 500,
    get scrollTop() { return scrollTop; },
    set scrollTop(value) { scrollTop = Math.max(0, Math.min(value, this.scrollHeight - this.clientHeight)); },
    getBoundingClientRect: () => ({ top: 0 }),
    querySelectorAll: () => rows,
    addEventListener: (name, fn) => { listeners[name] = fn; },
    removeEventListener: (name) => { delete listeners[name]; },
  };
  const state = {
    listRef: ref(el), contentRef: ref({}), scrollFrameRef: ref(null), userScrollRef: ref(false), scrollIdleTimerRef: ref(null),
    isAtBottomRef: ref(true), didInitialScrollRef: ref(true), restoreScrollRef: ref(null), localSendRef: ref(false),
    prevMessagesLenRef: ref(1), prevFirstMsgIdRef: ref(100), prevLastMsgIdRef: ref('100'),
    messages: [{ id:100, clientId:'100' }],
    olderOptionsRef: ref({ onRequestOlder: () => { older++; return true; }, hasMoreOlder: false, loadingOlder: false }),
    requestAnimationFrame: fn => { const id = ++frameId; frames.set(id, fn); return id; },
    cancelAnimationFrame: id => frames.delete(id),
    setTimeout: fn => { const id = ++timerId; timers.set(id, fn); return id; },
    clearTimeout: id => timers.delete(id), setShowScrollDown: () => {},
    ResizeObserver: class { constructor(fn) { observer = fn; } observe() {} disconnect() {} },
  };
  for (const name of ['checkIsAtBottom','cancelScheduledScroll','scrollToBottomInstant','scheduleBottom','captureVisibleAnchor']) {
    vm.runInNewContext(`${functions.get(name)}\nthis.${name} = ${name};`, state);
  }
  const cleanup = vm.runInNewContext(`(${listenersEffect})()`, state);
  return { state, el, listeners, rows, cleanup, get older() { return older; }, resize: () => observer(),
    frames: () => { for (const [id, fn] of [...frames]) { frames.delete(id); fn(); } },
    timers: () => { for (const [id, fn] of [...timers]) { timers.delete(id); fn(); } },
    layout: () => vm.runInNewContext(`(${layoutEffect})()`, state),
  };
}
test('late content growth stays pinned while following the newest message', () => {
  const f = fixture(); f.el.scrollHeight = 1200; f.resize(); f.frames();
  assert.equal(f.el.scrollTop, 700); f.cleanup();
});
test('manual upward scrolling cancels follow and late layout cannot pull it down', () => {
  const f = fixture(); f.listeners.wheel({ type:'wheel', deltaY:-50 });
  f.el.scrollTop = 300; f.listeners.scroll(); f.el.scrollHeight = 1200; f.resize(); f.timers(); f.frames();
  assert.equal(f.el.scrollTop, 300); assert.equal(f.state.isAtBottomRef.current, false); f.cleanup();
});
test('sending from history requests the bottom after insertion', () => {
  const f = fixture(); f.el.scrollTop = 100; f.state.isAtBottomRef.current = false;
  f.state.localSendRef.current = true; f.state.messages.push({ id:null, clientId:'pending' });
  f.layout(); f.frames(); assert.equal(f.el.scrollTop, 500); f.cleanup();
});
test('history prepend restores the visible anchor without including a concurrent append', () => {
  const f = fixture(); let rowTop = 0;
  const row = { dataset:{ scrollKey:'id_100' }, getBoundingClientRect: () => ({ top:rowTop-f.el.scrollTop, bottom:rowTop-f.el.scrollTop+100 }) };
  f.rows.push(row); f.state.olderOptionsRef.current.hasMoreOlder = true; f.el.scrollTop = 0;
  f.listeners.wheel({ type:'wheel', deltaY:-50 }); f.listeners.scroll(); assert.equal(f.older, 1);
  rowTop += 100; f.el.scrollHeight += 200;
  f.state.messages = [{id:99},{id:100,clientId:'100'},{id:101}]; f.layout();
  assert.equal(f.el.scrollTop, 100); f.cleanup();
});

function reconciliationFixture() {
  const file = path.resolve(__dirname, '../src/Messenger/ChatView.jsx');
  const parsed = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
  let source;
  function find(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === 'reconcileCachedHistory') source = node.getText(parsed);
    ts.forEachChild(node, find);
  }
  find(parsed);
  let finish;
  const request = new Promise(resolve => { finish = resolve; });
  const old = {id:5}, latest = {id:100};
  const state = { chatIdNum:7, cacheReconcileRef:ref(null), cacheReconcileTimerRef:ref(null), messagesRef:ref([old,latest]),
    mountedRef:ref(true), activeChatIdRef:ref(7), deletedMessageIdsRef:ref(new Set()), taskMetaRef:ref(null),
    rest:{ post:() => request }, writeChatCache:() => {}, setTimeout: (fn) => { state.retry = fn; return 1; },
  };
  state.setMessages = update => { state.messagesRef.current = update(state.messagesRef.current); };
  vm.runInNewContext(`${source}\nthis.run = reconcileCachedHistory;`, state);
  return { state, old, latest, finish };
}
test('reconciliation removes deleted messages outside the latest page', async () => {
  const f = reconciliationFixture(); const running = f.state.run();
  f.finish({data:{missingIds:[5]}}); await running;
  assert.deepEqual(Array.from(f.state.messagesRef.current, m => m.id), [100]);
  assert.equal(f.state.deletedMessageIdsRef.current.has(5), true);
});
test('reconciliation does not remove a message changed during its request', async () => {
  const f = reconciliationFixture(); const running = f.state.run();
  f.state.messagesRef.current = [{id:5, message:'new'}, f.latest];
  f.finish({data:{missingIds:[5]}}); await running;
  assert.deepEqual(Array.from(f.state.messagesRef.current, m => m.id), [5,100]);
  assert.equal(f.state.deletedMessageIdsRef.current.has(5), false);
  assert.equal(typeof f.state.retry, 'function');
});
test('incoming message is revealed while a pending outgoing message remains last', () => {
  const f = fixture();
  f.state.prevMessagesLenRef.current = 2;
  f.state.prevLastMsgIdRef.current = 'pending';
  f.state.messages = [{id:100,clientId:'100'},{id:101},{id:null,clientId:'pending'}];
  f.el.scrollHeight = 1100;
  f.layout(); f.resize(); f.frames();
  assert.equal(f.el.scrollTop, 600); f.cleanup();
});
test('cache reconciliation batches IDs and ignores IDs not requested', async () => {
  const f = reconciliationFixture();
  f.state.messagesRef.current = Array.from({length:501}, (_, index) => ({id:index+1}));
  const requests = [];
  f.state.rest.post = async (_url, payload) => {
    requests.push(payload.ids.length);
    return {data:{missingIds:[payload.ids[0], 99999]}};
  };
  await f.state.run();
  assert.deepEqual(requests, [500,1]);
  assert.equal(f.state.messagesRef.current.length, 499);
  assert.equal(f.state.deletedMessageIdsRef.current.has(99999), false);
});
