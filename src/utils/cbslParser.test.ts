import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractLatestReportPdfUrl,
  extractReportDate,
  isSafeCbslUrl,
  parseCbslReportText,
} from './cbslParser';

test('isSafeCbslUrl allows only official HTTPS CBSL hosts', () => {
  assert.equal(
    isSafeCbslUrl('https://www.cbsl.gov.lk/en/statistics/economic-indicators/price-report'),
    true
  );
  assert.equal(
    isSafeCbslUrl(
      'https://cbsl.gov.lk/sites/default/files/cbslweb_documents/statistics/pricerpt/price_report_20261220_e.pdf'
    ),
    true
  );
  // Reject insecure schemes, private/metadata hosts, and lookalike domains
  assert.equal(
    isSafeCbslUrl('http://www.cbsl.gov.lk/en/statistics/economic-indicators/price-report'),
    false
  );
  assert.equal(isSafeCbslUrl('https://localhost:3000/api/cbsl-prices'), false);
  assert.equal(isSafeCbslUrl('https://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isSafeCbslUrl('https://cbsl.gov.lk.evil.example/price_report_20261220_e.pdf'), false);
  assert.equal(isSafeCbslUrl('https://user:pass@www.cbsl.gov.lk/file.pdf'), false);
});

test('extractLatestReportPdfUrl picks the newest English PDF and ignores untrusted hosts', () => {
  const html = `
    <div>
      <a href="https://evil.example/price_report_20990101_e.pdf">Fake</a>
      <a href="/sites/default/files/cbslweb_documents/statistics/pricerpt/price_report_20261218_e.pdf">Old EN</a>
      <a href="/sites/default/files/cbslweb_documents/statistics/pricerpt/price_report_20261220_s.pdf">New SI</a>
      <a href="/sites/default/files/cbslweb_documents/statistics/pricerpt/price_report_20261220_e.pdf">New EN</a>
      <a href="/sites/default/files/other/annual_report_2026.pdf">Unrelated</a>
    </div>
  `;
  const url = extractLatestReportPdfUrl(html);
  assert.equal(
    url,
    'https://www.cbsl.gov.lk/sites/default/files/cbslweb_documents/statistics/pricerpt/price_report_20261220_e.pdf'
  );
});

test('extractReportDate reads date from filename first, then report text', () => {
  assert.equal(
    extractReportDate(
      'Daily Price Report',
      'https://www.cbsl.gov.lk/sites/default/files/price_report_20261220_e.pdf'
    ),
    '2026-12-20'
  );
  assert.equal(
    extractReportDate(
      'Central Bank of Sri Lanka - 19 December 2026',
      'https://www.cbsl.gov.lk/latest.pdf'
    ),
    '2026-12-19'
  );
});

test('parseCbslReportText extracts vegetable and fruit wholesale/retail prices cleanly', () => {
  const sampleReport = `
    Central Bank of Sri Lanka
    Daily Price Report - 20 December 2026
    Vegetables (Rs./kg)      Pettah WS   Dambulla WS   Pettah RT   Narahenpita RT
    Beans                    320.00      340.00        400.00      440.00
    Carrot                   250.00      275.00        340.00      360.00
    Tomato                   200.00      220.00        290.00      310.00
    Big Onion (Local)        210.00      205.00        280.00      295.00
    Big Onion (Imported)     180.00      185.00        240.00      250.00
    Green Chilli             410.00      395.00        580.00      600.00
    Red Onion (Local)        350.00      360.00        460.00      480.00
    Lime                     500.00      n.a.          680.00      700.00
    Banana (Sour)            140.00      145.00        210.00      220.00
    Papaw                    115.00      120.00        185.00      190.00
    Pineapple                310.00      320.00        440.00      460.00
    Mango (Karthakolomban)   330.00      340.00        480.00      500.00
    Watermelon               105.00      110.00        165.00      175.00
    Beans prices increased sharply in wholesale markets due to heavy rain across Nuwara Eliya, Welimada, Bandarawela, and Badulla regions affecting harvesting schedules and transport reliability across major routes.
  `;

  const parsed = parseCbslReportText(
    sampleReport,
    'https://www.cbsl.gov.lk/sites/default/files/price_report_20261220_e.pdf'
  );

  assert.equal(parsed.reportDate, '2026-12-20');
  const byId = new Map(parsed.items.map((item) => [item.productId, item]));

  assert.equal(byId.get('prod-beans')?.wholesalePrice, 320);
  assert.equal(byId.get('prod-beans')?.retailPrice, 400);
  assert.equal(byId.get('prod-tomato')?.wholesalePrice, 200);
  assert.equal(byId.get('prod-big-onion')?.wholesalePrice, 210); // local preferred over imported
  assert.equal(byId.get('prod-green-chilli')?.wholesalePrice, 410);
  assert.equal(byId.get('prod-lime')?.wholesalePrice, 500);
  assert.equal(byId.get('prod-banana')?.wholesalePrice, 140);
  assert.equal(byId.get('prod-papaya')?.wholesalePrice, 115);
  assert.equal(byId.get('prod-pineapple')?.wholesalePrice, 310);
  assert.equal(byId.get('prod-mango')?.wholesalePrice, 330);
  assert.equal(byId.get('prod-watermelon')?.wholesalePrice, 105);
});
