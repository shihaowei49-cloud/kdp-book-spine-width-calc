import { calculateCover, PAPER_STOCKS } from './lib.js';

const byId = (id) => document.getElementById(id);
const form = byId('cover-form');
const stock = byId('stock');
const spineMode = byId('spine-mode');
const barcodeMode = byId('barcode-mode');
const status = byId('status');
const results = byId('results');
const blueprint = byId('blueprint');
const inches = (value) => value.inches.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
const length = (value) => inches(value) + ' in / ' + (value.micrometers / 1000).toFixed(3) + ' mm';

const options = Object.entries(PAPER_STOCKS).map(([key, entry]) => {
  const option = document.createElement('option');
  option.value = key;
  option.textContent = entry.label;
  return option;
});
stock.replaceChildren(...options);
stock.value = 'cream';

function toggleFields(id, visible) {
  const fieldset = byId(id);
  fieldset.hidden = !visible;
  fieldset.disabled = !visible;
}

function updateFields() {
  const kdp = form.elements.publisher.value === 'kdp';
  const isCase = form.elements.binding.value === 'hardcover';
  spineMode.options[0].disabled = !kdp;
  if (!kdp && spineMode.value === 'stock') spineMode.value = 'template';
  toggleFields('caliper-fields', spineMode.value === 'caliper');
  toggleFields('template-fields', spineMode.value === 'template');
  toggleFields('case-fields', isCase);
  toggleFields('bleed-fields', !isCase);
  toggleFields('barcode-fields', barcodeMode.value === 'custom');
  byId('case-spine-label').hidden = spineMode.value === 'template';
  form.elements.spineAllowance.disabled = spineMode.value === 'template';
}

function positionGuide(id, rect, cover) {
  const guide = byId(id);
  guide.hidden = rect === null;
  if (!rect) return;
  for (const [key, dimension] of [['x', cover.fullWidth], ['y', cover.fullHeight],
    ['width', cover.fullWidth], ['height', cover.fullHeight]]) {
    guide.style.setProperty('--' + key, (100 * rect[key].picometers / dimension.picometers) + '%');
  }
}

function calculate(event) {
  event?.preventDefault();
  const data = new FormData(form);
  const options = {
    publisher: data.get('publisher'),
    binding: data.get('binding'),
    stock: data.get('stock'),
    pages: Number(data.get('pages')),
    trimWidth: data.get('trimWidth'),
    trimHeight: data.get('trimHeight'),
  };
  if (spineMode.value === 'template') options.templateSpineWidth = data.get('templateSpineWidth');
  if (spineMode.value === 'caliper') options.caliperPerPage = data.get('caliperPerPage');
  if (options.binding === 'hardcover') {
    options.hardcover = {
      wrap: data.get('wrap'), hinge: data.get('hinge'),
      panelExtraWidth: data.get('panelExtraWidth'), panelExtraHeight: data.get('panelExtraHeight'),
      spineAllowance: data.get('spineAllowance') ?? '0',
    };
  } else {
    options.outerBleed = data.get('outerBleed');
  }
  if (barcodeMode.value === 'off') options.barcode = false;
  if (barcodeMode.value === 'custom') {
    options.barcode = {
      width: data.get('barcodeWidth'), height: data.get('barcodeHeight'),
      insetRight: data.get('insetRight'), insetBottom: data.get('insetBottom'),
    };
  }
  try {
    const cover = calculateCover(options);
    const aspect = cover.fullWidth.picometers / cover.fullHeight.picometers;
    blueprint.style.setProperty('--aspect', String(aspect));
    blueprint.style.setProperty('--proof-width', 23 * aspect + 'rem');
    for (const [id, rect] of [
      ['back-panel', cover.backPanel], ['back-hinge', cover.backHinge], ['spine-panel', cover.spinePanel],
      ['front-hinge', cover.frontHinge], ['front-panel', cover.frontPanel], ['barcode-guide', cover.barcodeSafeZone],
    ]) positionGuide(id, rect, cover);
    byId('full-size').textContent = inches(cover.fullWidth) + ' × ' + inches(cover.fullHeight) + ' in';
    byId('spine-width').textContent = length(cover.spineWidth) + ' / ' + cover.spineWidth.thousandthInches + ' mil';
    byId('outer-label').textContent = cover.bleed ? 'Bleed per edge' : 'Turn-in per edge';
    byId('outer-size').textContent = length(cover.outerAllowance);
    byId('spine-edges').textContent = inches(cover.spinePanel.x) + ' in / ' + inches((cover.frontHinge ?? cover.frontPanel).x) + ' in';
    const zone = cover.barcodeSafeZone;
    byId('barcode-size').textContent = zone
      ? inches(zone.width) + ' × ' + inches(zone.height) + ' in at (' + inches(zone.x) + ', ' + inches(zone.y) + ') in'
      : 'No reserve specified';
    status.textContent = 'Calculated for ' + cover.pages + ' pages.';
    status.classList.remove('error');
    results.hidden = false;
  } catch (error) {
    status.textContent = error.message;
    status.classList.add('error');
    results.hidden = true;
  }
}

form.addEventListener('change', updateFields);
form.addEventListener('submit', calculate);
updateFields();
calculate();
