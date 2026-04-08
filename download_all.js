const { chromium } = require('C:/Users/user/AppData/Roaming/npm/node_modules/playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();

  await page.goto('https://portal.kosha.or.kr/business-apply-search/etc-biz/safety-environment-research/download/sub1', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(3000);

  async function downloadFile(formId, label, dlDir) {
    try {
      const formInfo = await page.evaluate(async (args) => {
        const res = await fetch('/api/portal24/bizA/p/files/getFileFormList', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ formId: args.formId })
        });
        return await res.json();
      }, { formId });

      if (!formInfo.payload || formInfo.payload.length === 0) { console.log('SKIP ' + label); return; }
      const { fileId } = formInfo.payload[0];

      const fileInfo = await page.evaluate(async (args) => {
        const res = await fetch('/api/portal24/bizA/p/files/getFileList', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileId: args.fileId, seq: 1, fileUploadType: '02', isDirect: 'N' })
        });
        return await res.json();
      }, { fileId });

      if (!fileInfo.payload || fileInfo.payload.length === 0) { console.log('NO INFO ' + label); return; }
      const fi = fileInfo.payload[0];

      const params = new URLSearchParams({ atcflNo: fi.atcflNo, atcflSeq: fi.atcflSeq, isDirect: 'N', taskSeCd: fi.taskSeCd || 'ACM' });
      const dlUrl = '/api/portal24/bizA/p/files/downloadAtchFile?' + params.toString();

      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 120000 }),
        page.evaluate((url) => { const a = document.createElement('a'); a.href = url; a.setAttribute('download', ''); document.body.append(a); a.click(); document.body.removeChild(a); }, dlUrl)
      ]);

      const filename = download.suggestedFilename() || fi.orgnlAtchFileNm || label + '.zip';
      const savePath = path.join(dlDir, filename);
      await download.saveAs(savePath);
      const stat = fs.statSync(savePath);
      console.log('OK ' + label + ' -> ' + filename + ' (' + (stat.size / 1024 / 1024).toFixed(1) + 'MB)');
    } catch (e) {
      console.log('ERR ' + label + ': ' + e.message.substring(0, 100));
    }
  }

  // ============================================================
  // 1. 근로환경조사 - 추가 포맷
  // ============================================================
  const kwcsDir = 'C:/Users/user/Downloads/kosha/근로환경조사';
  if (!fs.existsSync(kwcsDir)) fs.mkdirSync(kwcsDir, { recursive: true });

  const kwcsFiles = [
    { id: '10529', l: '7차_DTA' }, { id: '10530', l: '7차_SAS' }, { id: '10531', l: '7차_SAV' }, { id: '10532', l: '7차_XLS' },
    { id: '10525', l: '6차_DTA' }, { id: '10526', l: '6차_SAS' }, { id: '10527', l: '6차_XLS' },
    { id: '10520', l: '5차_DTA' }, { id: '10521', l: '5차_SAS' }, { id: '10522', l: '5차_SAV' }, { id: '10523', l: '5차_XLS' },
    { id: '10515', l: '4차_DTA' }, { id: '10516', l: '4차_SAS' }, { id: '10517', l: '4차_SAV' }, { id: '10518', l: '4차_XLS' },
    { id: '10510', l: '3차_DTA' }, { id: '10511', l: '3차_SAS' }, { id: '10512', l: '3차_SAV' }, { id: '10513', l: '3차_XLS' },
    { id: '10505', l: '2차_DTA' }, { id: '10506', l: '2차_SAS' }, { id: '10507', l: '2차_SAV' }, { id: '10508', l: '2차_XLS' },
    { id: '10500', l: '1차_DTA' }, { id: '10501', l: '1차_SAS' }, { id: '10502', l: '1차_SAV' }, { id: '10503', l: '1차_XLS' },
    { id: '10556', l: '7차_DAT_영문' }, { id: '10554', l: '6차_CSV_영문' }, { id: '10552', l: '5차_CSV_영문' },
    { id: '10550', l: '4차_CSV_영문' }, { id: '10548', l: '3차_CSV_영문' }, { id: '10546', l: '2차_CSV_영문' }, { id: '10544', l: '1차_CSV_영문' },
  ];

  console.log('=== 근로환경조사 추가 포맷 (' + kwcsFiles.length + '개) ===');
  for (const f of kwcsFiles) {
    await downloadFile(f.id, f.l, kwcsDir);
  }

  // ============================================================
  // 2. 산업안전보건실태조사 (T12)
  // ============================================================
  console.log('\n=== 산업안전보건실태조사 formId 조회 ===');
  const oshDir = 'C:/Users/user/Downloads/kosha/산업안전보건실태조사';
  if (!fs.existsSync(oshDir)) fs.mkdirSync(oshDir, { recursive: true });

  const loadedT12 = [];
  const respHandler = res => { if (res.url().includes('T12')) loadedT12.push(res.url()); };
  page.on('response', respHandler);

  await page.evaluate(() => {
    document.querySelector('#app').__vue_app__.config.globalProperties.$router.push({
      name: 'VCPDG04206T12',
      state: { aplyInfo: JSON.stringify({ selectedJobId: '5', selectedDataId: '2', selectedPurposeId: '2', selectedSatisfactionId: '2', picEml: 'sanoramyun8@gmail.com', emailAddress: 'sanoramyun8@gmail.com', rschExmnDataTypeCd: '01', rschActvExmnTypeCd: '30' }) }
    });
  });
  await page.waitForTimeout(5000);

  for (const url of loadedT12) {
    if (url.includes('T12')) {
      const code = await page.evaluate(async (u) => (await fetch(u)).text(), url);
      const matches = code.match(/url:"(\d+)"/g);
      const labels = code.match(/label:"([^"]+)"/g);
      const years = code.match(/year:(\d+)/g);
      console.log('T12 years:', years);

      if (matches) {
        const ids = matches.map(m => m.replace('url:"', '').replace('"', ''));
        const lbls = labels ? labels.map(l => l.replace('label:"', '').replace('"', '')) : [];
        console.log('산업안전보건실태조사 다운로드 (' + ids.filter(i => i !== '').length + '개)');
        let idx = 0;
        for (const id of ids) {
          if (id === '') { idx++; continue; }
          const lbl = (years ? years[Math.floor(idx / (lbls.length / (years.length || 1)))] : '') + '_' + (lbls[idx] || 'file_' + idx);
          await downloadFile(id, lbl, oshDir);
          idx++;
        }
      }
    }
  }
  page.off('response', respHandler);

  // ============================================================
  // 3. 작업환경실태조사 (T14)
  // ============================================================
  console.log('\n=== 작업환경실태조사 formId 조회 ===');
  const weDir = 'C:/Users/user/Downloads/kosha/작업환경실태조사';
  if (!fs.existsSync(weDir)) fs.mkdirSync(weDir, { recursive: true });

  const loadedT14 = [];
  const respHandler2 = res => { if (res.url().includes('T14')) loadedT14.push(res.url()); };
  page.on('response', respHandler2);

  await page.evaluate(() => {
    document.querySelector('#app').__vue_app__.config.globalProperties.$router.push({
      name: 'VCPDG04206T14',
      state: { aplyInfo: JSON.stringify({ selectedJobId: '5', selectedDataId: '3', selectedPurposeId: '2', selectedSatisfactionId: '2', picEml: 'sanoramyun8@gmail.com', emailAddress: 'sanoramyun8@gmail.com', rschExmnDataTypeCd: '01', rschActvExmnTypeCd: '20' }) }
    });
  });
  await page.waitForTimeout(5000);

  for (const url of loadedT14) {
    if (url.includes('T14')) {
      const code = await page.evaluate(async (u) => (await fetch(u)).text(), url);
      const matches = code.match(/url:"(\d+)"/g);
      const labels = code.match(/label:"([^"]+)"/g);
      const years = code.match(/year:(\d+)/g);
      console.log('T14 years:', years);

      if (matches) {
        const ids = matches.map(m => m.replace('url:"', '').replace('"', ''));
        const lbls = labels ? labels.map(l => l.replace('label:"', '').replace('"', '')) : [];
        console.log('작업환경실태조사 다운로드 (' + ids.filter(i => i !== '').length + '개)');
        let idx = 0;
        for (const id of ids) {
          if (id === '') { idx++; continue; }
          const lbl = (lbls[idx] || 'file_' + idx);
          await downloadFile(id, lbl, weDir);
          idx++;
        }
      }
    }
  }

  // ============================================================
  // 최종 결과
  // ============================================================
  console.log('\n========== FINAL RESULT ==========');
  const dirs = ['근로환경조사', '산업안전보건실태조사', '작업환경실태조사'];
  for (const d of dirs) {
    const dir = path.join('C:/Users/user/Downloads/kosha', d);
    if (fs.existsSync(dir)) {
      const files = fs.readdirSync(dir);
      let total = 0;
      files.forEach(f => { total += fs.statSync(path.join(dir, f)).size; });
      console.log(d + ': ' + files.length + '개 파일, ' + (total / 1024 / 1024).toFixed(1) + 'MB');
      files.forEach(f => {
        const s = fs.statSync(path.join(dir, f));
        console.log('  ' + f + ' (' + (s.size / 1024 / 1024).toFixed(1) + 'MB)');
      });
    }
  }

  await browser.close();
  console.log('\nALL DONE!');
})().catch(e => console.error('FATAL:', e));
