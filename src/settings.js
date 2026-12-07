'use strict';
// Settings kept on this computer: which NkwaCare address to open (client.nkwacare.app, or a hospital's own address),
// the receipt printer, and the window size. A small JSON file in the app's user-data folder.
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const DEFAULTS = { address: 'https://client.nkwacare.app', receiptPrinter: '', printWithoutAsking: false, bounds: null, maximized: false };
const file = () => path.join(app.getPath('userData'), 'settings.json');

function load() {
  try { return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(file(), 'utf8')) }; } catch (_) { return { ...DEFAULTS }; }
}
function save(s) {
  try { fs.mkdirSync(path.dirname(file()), { recursive: true }); fs.writeFileSync(file(), JSON.stringify(s, null, 1)); } catch (_) { /* nothing to do */ }
}

// Only NkwaCare addresses: nkwacare.app and its sub-addresses, or a hospital's own https address.
function cleanAddress(raw) {
  let u;
  try { u = new URL(/^https?:\/\//i.test(String(raw).trim()) ? String(raw).trim() : `https://${String(raw).trim()}`); } catch (_) { return null; }
  if (u.protocol !== 'https:' || !/^[a-z0-9.-]+$/i.test(u.hostname) || !u.hostname.includes('.')) return null;
  return `https://${u.hostname.toLowerCase()}`;
}

module.exports = { load, save, cleanAddress, DEFAULTS };
