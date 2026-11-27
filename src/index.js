const PM_PER_INCH = 25_400_000_000n;
const PM_PER_MM = 1_000_000_000n;
const PM_PER_UM = 1_000_000n;
const PM_PER_MIL = 25_400_000n;
const MAX_SAFE_PM = BigInt(Number.MAX_SAFE_INTEGER);

const units = {
  in: { scale: PM_PER_INCH, decimals: 8 },
  mm: { scale: PM_PER_MM, decimals: 3 },
  um: { scale: PM_PER_UM, decimals: 0 },
  mil: { scale: PM_PER_MIL, decimals: 0 },
};

export const PAPER_STOCKS = Object.freeze({
  white: Object.freeze({ label: 'White (black ink)', kdpInchesPerPage: '0.002252' }),
  cream: Object.freeze({ label: 'Cream (black ink)', kdpInchesPerPage: '0.002500' }),
  groundwood: Object.freeze({ label: 'Groundwood (black ink)', kdpInchesPerPage: '0.002350' }),
  standardColor: Object.freeze({ label: 'Standard color', kdpInchesPerPage: '0.002252' }),
  premiumColor: Object.freeze({ label: 'Premium color', kdpInchesPerPage: '0.002347' }),
});

function length(value, unit, name) {
  const { scale, decimals } = units[unit];
  const text = typeof value === 'number' || typeof value === 'string' ? String(value).trim() : '';
  const parts = /^(?:(\d+)(?:\.(\d+))?|\.(\d+))$/.exec(text);
  const fraction = parts?.[2] ?? parts?.[3] ?? '';
  if (!parts || fraction.length > decimals || (parts[1]?.length ?? 0) > 16) {
    throw new RangeError(name + ' must be a nonnegative ' + unit + ' decimal with at most ' + decimals + ' fractional digits.');
  }
  const pm = BigInt(parts[1] ?? '0') * scale + BigInt(fraction || '0') * (scale / 10n ** BigInt(fraction.length));
  if (pm > MAX_SAFE_PM) throw new RangeError(name + ' exceeds the supported length.');
  return pm;
}

function rounded(value, unit) {
  return Number((value + unit / 2n) / unit);
}

function measurement(pm) {
  if (pm > MAX_SAFE_PM) throw new RangeError('Calculated geometry exceeds the supported length.');
  return {
    picometers: Number(pm),
    micrometers: rounded(pm, PM_PER_UM),
    thousandthInches: rounded(pm, PM_PER_MIL),
    inches: rounded(pm, PM_PER_INCH / 100_000_000n) / 100_000_000,
  };
}

function rect(x, y, width, height) {
  return { x: measurement(x), y: measurement(y), width: measurement(width), height: measurement(height) };
}

const paperbackBleed = length('0.125', 'in', 'outerBleed');

function hardcoverDimensions(hardcover, read) {
  if (!hardcover || typeof hardcover !== 'object') {
    throw new TypeError('Hardcover needs wrap, hinge, panelExtraWidth, panelExtraHeight and spineAllowance from a template.');
  }
  const { wrap, hinge, panelExtraWidth, panelExtraHeight, spineAllowance } = hardcover;
  return {
    outer: read(wrap, 'hardcover.wrap'),
    hinge: read(hinge, 'hardcover.hinge'),
    extraWidth: read(panelExtraWidth, 'hardcover.panelExtraWidth'),
    extraHeight: read(panelExtraHeight, 'hardcover.panelExtraHeight'),
    spineAllowance: read(spineAllowance, 'hardcover.spineAllowance'),
  };
}

function barcodeRectangle(barcode, publisher, binding, read, x, y, panelWidth, panelHeight) {
  if (barcode === false) return null;
  if (barcode === undefined && publisher === 'ingramspark') {
    return null;
  }
  const defaults = {
    width: '2', height: '1.2', insetRight: '0.25',
    insetBottom: binding === 'hardcover' ? '0.760' : '0.25',
  };
  const values = barcode === undefined ? defaults : barcode;
  if (!values || typeof values !== 'object') throw new TypeError('barcode must be an object or false.');
  const parse = barcode === undefined ? (value, name) => length(value, 'in', name) : read;
  const width = parse(values.width, 'barcode.width');
  const height = parse(values.height, 'barcode.height');
  const insetRight = parse(values.insetRight, 'barcode.insetRight');
  const insetBottom = parse(values.insetBottom, 'barcode.insetBottom');
  if (width === 0n || height === 0n || width + insetRight > panelWidth || height + insetBottom > panelHeight) {
    throw new RangeError('The barcode reserve must fit inside the back panel.');
  }
  return rect(x + panelWidth - insetRight - width, y + panelHeight - insetBottom - height, width, height);
}

/** Calculate a left-to-right cover in top-left page coordinates. */
export function calculateCover({
  publisher = 'kdp', binding = 'paperback', stock = 'white', pages, trimWidth, trimHeight, unit = 'in',
  caliperPerPage, templateSpineWidth, outerBleed, hardcover, barcode,
} = {}) {
  if (publisher !== 'kdp' && publisher !== 'ingramspark') throw new RangeError('Unknown publisher.');
  if (binding !== 'paperback' && binding !== 'hardcover') throw new RangeError('Unknown binding.');
  if (typeof stock !== 'string' || !Object.hasOwn(PAPER_STOCKS, stock)) throw new RangeError('Unknown paper stock.');
  if (typeof unit !== 'string' || !Object.hasOwn(units, unit)) throw new RangeError('Unknown length unit.');
  if (!Number.isSafeInteger(pages) || pages <= 0 || pages % 2 !== 0) {
    throw new RangeError('Use the final positive even interior page count.');
  }
  const read = (value, name) => length(value, unit, name);
  const trimW = read(trimWidth, 'trimWidth');
  const trimH = read(trimHeight, 'trimHeight');
  if (trimW === 0n || trimH === 0n) throw new RangeError('Trim dimensions must be positive.');
  if (binding === 'hardcover' && outerBleed !== undefined) {
    throw new RangeError('Set hardcover.wrap for the outer allowance of a hardcover.');
  }
  const geometry = binding === 'hardcover'
    ? hardcoverDimensions(hardcover, read)
    : {
        outer: outerBleed === undefined ? paperbackBleed : read(outerBleed, 'outerBleed'),
        hinge: 0n, extraWidth: 0n, extraHeight: 0n, spineAllowance: 0n,
      };

  if (templateSpineWidth !== undefined && caliperPerPage !== undefined) {
    throw new RangeError('Supply either templateSpineWidth or caliperPerPage.');
  }
  let spineSource = 'template';
  let spine = 0n;
  if (templateSpineWidth !== undefined) {
    spine = read(templateSpineWidth, 'templateSpineWidth');
  } else {
    let caliper;
    if (caliperPerPage !== undefined) {
      caliper = read(caliperPerPage, 'caliperPerPage');
      if (caliper === 0n) throw new RangeError('caliperPerPage must be positive.');
      spineSource = 'custom-caliper';
    } else if (publisher === 'kdp') {
      caliper = length(PAPER_STOCKS[stock].kdpInchesPerPage, 'in', 'stock caliper');
      spineSource = 'kdp-paperback-factor';
    } else {
      throw new RangeError('IngramSpark needs caliperPerPage or templateSpineWidth for the selected stock.');
    }
    spine = BigInt(pages) * caliper + geometry.spineAllowance;
  }
  if (spine === 0n) throw new RangeError('Spine width must be positive.');

  const { outer, hinge, extraWidth, extraHeight } = geometry;
  const panelWidth = trimW + extraWidth;
  const panelHeight = trimH + extraHeight;
  const spineX = outer + panelWidth + hinge;
  const spineRight = spineX + spine;
  const frontX = spineRight + hinge;
  const fullWidth = frontX + panelWidth + outer;
  const fullHeight = panelHeight + 2n * outer;
  const outerAllowance = measurement(outer);

  return {
    publisher, binding, stock, pages, spineSource,
    trimWidth: measurement(trimW), trimHeight: measurement(trimH),
    spineWidth: measurement(spine),
    fullWidth: measurement(fullWidth), fullHeight: measurement(fullHeight),
    outerAllowance,
    bleed: binding === 'paperback' ? outerAllowance : null,
    wrap: binding === 'hardcover' ? outerAllowance : null,
    backPanel: rect(outer, outer, panelWidth, panelHeight),
    frontPanel: rect(frontX, outer, panelWidth, panelHeight),
    spinePanel: rect(spineX, outer, spine, panelHeight),
    backHinge: hinge === 0n ? null : rect(spineX - hinge, outer, hinge, panelHeight),
    frontHinge: hinge === 0n ? null : rect(spineRight, outer, hinge, panelHeight),
    barcodeSafeZone: barcodeRectangle(barcode, publisher, binding, read, outer, outer, panelWidth, panelHeight),
  };
}
