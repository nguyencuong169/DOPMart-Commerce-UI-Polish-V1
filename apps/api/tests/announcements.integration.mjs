// This test only sends synthetic notices to opted-in accounts on an isolated demo DB.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

assert.equal(process.env.DOP_ANNOUNCEMENTS_FIXTURE, '1');
const db = new URL(process.env.DATABASE_URL);
const base = new URL(process.env.DOP_ANNOUNCEMENTS_API);
assert.equal(db.hostname, '127.0.0.1');
assert.match(db.pathname, /^\/dopmart_qa_/);
assert.equal(base.hostname, '127.0.0.1');
const report = readFileSync(new URL('../../../TEST_LOGIN_ACCOUNTS.generated.md', import.meta.url), 'utf8');
assert.ok(report.includes('DB: ' + db.pathname.slice(1) + '.'));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function req(path, token, method = 'GET', body, status = method === 'POST' ? 201 : 200) {
  const response = await fetch(base.href.replace(/\/$/, '') + path, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.json();
  const accepted = Array.isArray(status) ? status : [status];
  assert.ok(accepted.includes(response.status), method + ' ' + path + ' ' + response.status + ' ' + JSON.stringify(response.ok ? {} : result));
  return result;
}
function login(email, staff = false) {
  const line = report.split('\n').find(line => line.includes('`' + email + '`'));
  assert.ok(line);
  return req(staff ? '/auth/login' : '/customer/login', null, 'POST', { email, password: line.split('`')[3] });
}
const campaigns = '/admin/announcement-campaigns';
const prefs = '/commerce/notification-preferences';
const inbox = '/commerce/notifications';
const manager = (await login('hung.cuong.admin@dopmart.vn', true)).accessToken;
const productManager = (await login('ngoc.anh.admin@dopmart.vn', true)).accessToken;
const first = (await login('customer01@dopmart.vn')).token;
const second = (await login('customer02@dopmart.vn')).token;
const guestOptOut = (await login('customer03@dopmart.vn')).token;
const patch = (token, body, status) => req(prefs, token, 'PATCH', body, status);
const getCampaignAudience = id => req(campaigns + '/' + id + '/audience', manager);
const publish = (id, candidate, status) => req(campaigns + '/' + id + '/publish', manager, 'POST', candidate, status);
const create = (kind,title,body) => req(campaigns, manager, 'POST', {kind,title,body});
const rows = token => req(inbox, token).then(r => r.items);

const subscribers = [];
async function listener(token) {
  const controller = new AbortController();
  subscribers.push(controller);
  const stream = await fetch(base.href.replace(/\/$/, '') + inbox + '/events', {
    headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]),
  });
  assert.equal(stream.status, 200);
  const reader = stream.body.getReader(), decoder = new TextDecoder();
  let pending = '', count = 0;
  void (async () => {
    while (true) {
      const read = await reader.read();
      if (read.done) return;
      pending += decoder.decode(read.value,{stream:true}).replace(/\r/g,'');
      const frames = pending.split('\n\n');
      pending = frames.pop() ?? '';
      for (const frame of frames) {
        const data = frame.split('\n').find(line => line.startsWith('data:'));
        if (data && JSON.parse(data.slice(5)).kind === 'sync') count++;
      }
    }
  })().catch(() => {});
  async function wait(target) {
    const deadline = Date.now()+2000;
    while (count<target && Date.now()<deadline) await sleep(15);
    assert.ok(count>=target,'A committed campaign should reach the intended inbox via SSE');
  }
  await wait(1);
  return { count:()=>count, wait };
}

try {
  await req(prefs, null, 'GET', undefined, 401);
  await req(prefs, manager, 'PATCH', { news: true }, 401);
  await req(campaigns, productManager, 'GET', undefined, 403);
  await req(campaigns, productManager, 'POST', { kind:'news',title:'QA',body:'QA' }, 403);
  await req(campaigns, first, 'GET', undefined, 401);
  for (const token of [first, second, guestOptOut]) {
    assert.deepEqual(await req(prefs, token), { news:false,promotions:false });
  }
  await patch(first, { news:'true',customerId:'seed-customer-2' }, 400);
  await Promise.all([patch(first,{news:true}),patch(first,{promotions:true})]);
  assert.deepEqual(await req(prefs,first),{news:true,promotions:true});
  await patch(first,{promotions:false});
  await patch(second,{promotions:true});

  const news = await create('news','QA Tin DOP Mart','Tin cửa hàng chỉ cho người đăng ký.');
  assert.equal(news.publishedAt,null);
  assert.ok(!(await rows(first)).some(r=>r.title===news.title),'Draft must not send');
  const draftAudience = await getCampaignAudience(news.id);
  assert.equal(draftAudience.recipientCount,1);
  await patch(second,{news:true});
  assert.equal((await publish(news.id,draftAudience,409)).code,'CAMPAIGN_AUDIENCE_CHANGED');
  await patch(second,{news:false});
  const edited = await req(campaigns + '/' + news.id, manager, 'PATCH', {
    kind:'news',title:'QA Tin DOP Mart đã sửa',body:'Nội dung mới.',revision:news.revision,
  });
  assert.equal((await publish(news.id,draftAudience,409)).code,'CAMPAIGN_CHANGED');

  const [firstStream, secondStream, nonSubscriberStream] = await Promise.all([
    listener(first), listener(second), listener(guestOptOut),
  ]);
  const approvedNews = await getCampaignAudience(news.id);
  // Two admins confirm the same revision. The second may see a serialization
  // conflict or the committed result. Neither path may send twice.
  const otherAdmin = (await login('tu.anh.admin@dopmart.vn', true)).accessToken;
  const attempts = await Promise.all([manager, otherAdmin].map(token =>
    req(campaigns + '/' + news.id + '/publish', token, 'POST', approvedNews, [201,409])));
  const delivered = attempts.find(row => row.publishedAt);
  assert.ok(delivered, 'At least one publish must commit');
  for (const row of attempts) {
    if (row.code === 'CAMPAIGN_CHANGED') continue;
    assert.deepEqual(row, delivered);
  }
  const afterPublish = await req(campaigns + '/' + news.id, otherAdmin, 'PATCH', {
    revision:delivered.revision,kind:'news',title:'Không được sửa sau khi gửi',body:'QA',
  },409);
  assert.equal(afterPublish.code,'CAMPAIGN_CHANGED');
  assert.deepEqual(await req(campaigns + '/' + news.id, manager), delivered);
  assert.equal(delivered.recipientCount,1);
  assert.equal(delivered.revision,edited.revision+1);
  assert.deepEqual(await publish(news.id,approvedNews),delivered);
  await firstStream.wait(2);
  await sleep(130);
  assert.equal(firstStream.count(),2,'Publish retry must not resignal');
  assert.equal(secondStream.count(),1);
  assert.equal(nonSubscriberStream.count(),1);
  const newAlerts = (await rows(first)).filter(r=>r.title===edited.title);
  assert.equal(newAlerts.length,1);
  assert.equal(newAlerts[0].kind,'announcement_news');
  assert.equal(newAlerts[0].href,null);

  const deal = await create('promotions','QA Khuyến mãi','Mở Ưu đãi để xem.');
  assert.equal((await getCampaignAudience(deal.id)).recipientCount,1);
  await publish(deal.id,await getCampaignAudience(deal.id));
  await secondStream.wait(2);
  assert.equal((await rows(second)).find(r=>r.title===deal.title)?.href,'/deals');
  assert.ok(!(await rows(first)).some(r=>r.title===deal.title));

  await patch(first,{news:false});
  const later = await create('news','QA Tin sau khi tắt','Không gửi khi chưa có người nhận.');
  assert.equal((await getCampaignAudience(later.id)).recipientCount,0);
  await publish(later.id,await getCampaignAudience(later.id),400);
  assert.ok(!(await rows(first)).some(r=>r.title===later.title));
  assert.ok((await rows(second)).some(r=>r.kind==='order_completed'),'Opt-out must not discard order alerts');
  assert.ok((await rows(guestOptOut)).every(r=>!r.kind.startsWith('announcement_')));
  console.log('PASS: opt-in defaults and topic isolation, stale previews, edits, safe publish retry, SSE delivery and opt-out.');
} finally { subscribers.forEach(c=>c.abort()); }
