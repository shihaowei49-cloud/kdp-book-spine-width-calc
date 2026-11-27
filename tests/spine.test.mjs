import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateCover, PAPER_STOCKS } from '../src/index.js';

const paperback = { pages: 264, trimWidth: '6', trimHeight: '9', stock: 'cream' };

test('KDP cream paperback matches the full-wrap proof and back-panel reserve', () => {
  const cover = calculateCover(paperback);
  assert.deepEqual(cover.spineWidth, { picometers: 16_764_000_000, micrometers: 16_764, thousandthInches: 660, inches: 0.66 });
  assert.equal(cover.fullWidth.thousandthInches, 12_910);
  assert.equal(cover.fullHeight.thousandthInches, 9_250);
  assert.equal(cover.bleed.inches, 0.125);
  assert.equal(cover.wrap, null);
  assert.equal(cover.spinePanel.x.inches, 6.125);
  assert.equal(cover.frontPanel.x.inches, 6.785);
  assert.equal(cover.barcodeSafeZone.x.inches, 3.875);
  assert.equal(cover.barcodeSafeZone.y.inches, 7.675);
});

test('all KDP stock factors accumulate before rounding', () => {
  const expected = {
    white: 14_300_200_000, cream: 15_875_000_000, groundwood: 14_922_500_000,
    standardColor: 14_300_200_000, premiumColor: 14_903_450_000,
  };
  assert.deepEqual(Object.keys(PAPER_STOCKS), Object.keys(expected));
  for (const [stock, spinePicometers] of Object.entries(expected)) {
    const result = calculateCover({ ...paperback, pages: 250, stock });
    assert.equal(result.spineWidth.picometers, spinePicometers, stock);
  }
  const white = calculateCover({ ...paperback, stock: 'white', pages: 250 });
  assert.equal(white.spineWidth.inches, 0.563);
  assert.equal(white.spineWidth.micrometers, 14_300);
});

test('white stock retains fractional micrometers until the display boundary', () => {
  const white = calculateCover({ ...paperback, stock: 'white', pages: 24 });
  assert.equal(white.spineWidth.picometers, 1_372_819_200);
  assert.equal(white.spineWidth.micrometers, 1373);
  assert.equal(white.spineWidth.thousandthInches, 54);
  assert.equal(white.spineWidth.inches, 0.054048);
});

test('equivalent inch, millimeter, micrometer and mil trim inputs yield identical geometry', () => {
  const imperial = calculateCover(paperback);
  for (const [unit, trimWidth, trimHeight] of [
    ['mm', '152.400', '228.600'], ['um', 152_400, 228_600], ['mil', 6000, 9000],
  ]) {
    assert.deepEqual(calculateCover({ ...paperback, unit, trimWidth, trimHeight }), imperial);
  }
});

test('a half-mil is rounded up after adding the panels and bleed', () => {
  const cover = calculateCover({ ...paperback, templateSpineWidth: '.5005' });
  assert.equal(cover.spineWidth.thousandthInches, 501);
  assert.equal(cover.fullWidth.thousandthInches, 12_751);
});

const hardcover = {
  wrap: '.5', hinge: '.375', panelExtraWidth: '.125',
  panelExtraHeight: '.25', spineAllowance: '.0625',
};

test('KDP case geometry models separate boards, hinges and turn-in', () => {
  const cover = calculateCover({ ...paperback, pages: 240, binding: 'hardcover', hardcover });
  assert.equal(cover.spineWidth.inches, 0.6625);
  assert.equal(cover.fullWidth.inches, 14.6625);
  assert.equal(cover.fullHeight.inches, 10.25);
  assert.equal(cover.backPanel.width.inches, 6.125);
  assert.equal(cover.backHinge.x.inches, 6.625);
  assert.equal(cover.spinePanel.x.inches, 7);
  assert.equal(cover.frontHinge.x.inches, 7.6625);
  assert.equal(cover.frontPanel.x.inches, 8.0375);
  assert.equal(cover.bleed, null);
  assert.equal(cover.wrap.inches, 0.5);
});

test('default KDP hardcover barcode leaves 0.760 in below the reserve on the back panel', () => {
  const { backPanel, barcodeSafeZone } = calculateCover({ ...paperback, binding: 'hardcover', hardcover });
  const clearance = (backPanel.y.picometers + backPanel.height.picometers)
    - (barcodeSafeZone.y.picometers + barcodeSafeZone.height.picometers);
  assert.equal(clearance, 19_304_000_000);
});

test('IngramSpark paperback uses the specified caliper and custom barcode guides', () => {
  const cover = calculateCover({
    publisher: 'ingramspark', binding: 'paperback', stock: 'premiumColor', unit: 'mm',
    pages: 200, trimWidth: '152.4', trimHeight: '228.6', caliperPerPage: '.067',
    outerBleed: '3.175',
    barcode: { width: 45, height: 25, insetRight: 6, insetBottom: 7 },
  });
  assert.equal(cover.spineSource, 'custom-caliper');
  assert.equal(cover.spineWidth.micrometers, 13_400);
  assert.equal(cover.fullWidth.micrometers, 324_550);
  assert.equal(cover.barcodeSafeZone.x.micrometers, 104_575);
  assert.equal(cover.barcodeSafeZone.y.micrometers, 199_775);
});

test('IngramSpark hardcover accepts the final template spine without adding its allowance', () => {
  const cover = calculateCover({
    ...paperback, publisher: 'ingramspark', binding: 'hardcover', hardcover, templateSpineWidth: '.75',
  });
  assert.equal(cover.spineSource, 'template');
  assert.equal(cover.spineWidth.inches, 0.75);
  assert.equal(cover.fullWidth.inches, 14.75);
  assert.equal(cover.barcodeSafeZone, null);
});

test('custom paperback bleed and an explicitly disabled barcode leave the spine fixed', () => {
  const cover = calculateCover({ ...paperback, outerBleed: '0.25', barcode: false });
  assert.equal(cover.spineWidth.inches, 0.66);
  assert.equal(cover.fullWidth.inches, 13.16);
  assert.equal(cover.barcodeSafeZone, null);
});

test('invalid units, dimensions, templates, barcode reserves and page counts fail explicitly', () => {
  for (const options of [
    { pages: 263 }, { pages: 0 }, { pages: '264' }, { pages: Infinity },
    { publisher: 'other' }, { binding: 'other' }, { stock: 'toString' }, { unit: '__proto__' },
    { trimWidth: '0' }, { trimWidth: '-6' }, { trimWidth: '6.000000001' },
    { trimWidth: '300000' }, { caliperPerPage: '0' }, { templateSpineWidth: '0' },
    { binding: 'hardcover' }, { binding: 'hardcover', hardcover, outerBleed: '.125' },
    { publisher: 'ingramspark' }, { templateSpineWidth: '1', caliperPerPage: '.003' },
    { barcode: { width: 7, height: 1, insetRight: 0, insetBottom: 0 } },
    { barcode: { width: 0, height: 1, insetRight: 0, insetBottom: 0 } },
  ]) assert.throws(() => calculateCover({ ...paperback, ...options }), Error, JSON.stringify(options));
});
