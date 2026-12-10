#!/usr/bin/env node
// Merges a batch file (JSON: {"characters"?: [...], "cartoons": [...]})
// into fulltext/image-index.progress.jsonl, then rebuilds the artifacts.
// Usage: node addBatch.js <batch.json>
'use strict';
const fs = require('fs');
const path = require('path');

const DIR = __dirname;
const PROGRESS = path.join(DIR, 'image-index.progress.jsonl');
const batchFile = process.argv[2];
if (!batchFile) { console.error('usage: node addBatch.js <batch.json>'); process.exit(1); }

const batch = JSON.parse(fs.readFileSync(batchFile, 'utf8'));

// title/date lookup from node/allImages.txt (same date regex as angular gapImages.js)
const meta = {};
fs.readFileSync(path.join(DIR, '..', 'node', 'allImages.txt'), 'utf8').split('\n').forEach(function (line) {
    if (line.length < 6) return;
    const p = line.split('_#_');
    let m = /(\d+\/\d+\/\d+)/.exec(p[3]);
    if (!m) m = /(\d+\/\d+)/.exec(p[3]);
    meta[p[1]] = { title: p[2], date: m ? m[1] : '???' };
});
(batch.cartoons || []).forEach(function (c) {
    if (!c.title && meta[c.file]) { c.title = meta[c.file].title; c.date = meta[c.file].date; }
});
const lines = fs.existsSync(PROGRESS)
    ? fs.readFileSync(PROGRESS, 'utf8').split('\n').filter(function (l) { return l.trim().length > 0; })
    : [];

let characters = [];
const seen = {};
const out = [];
lines.forEach(function (line) {
    const rec = JSON.parse(line);
    if (rec.meta === 'characters') { characters = rec.characters; return; }
    seen[rec.file] = true;
    out.push(line);
});

const charName = function (c) { return typeof c === 'string' ? c : (c.id || c.label || String(c)); };
const hasChar = function (characters, n) { return characters.some(function (x) { return charName(x) === n; }); };
const addChar = function (characters, n) { if (!hasChar(characters, n)) characters.push({ id: n, label: n }); };

(batch.characters || []).forEach(function (c) { addChar(characters, charName(c)); });
// also register any speaker used in the batch's cartoons
(batch.cartoons || []).forEach(function (c) {
    (c.panels || []).forEach(function (p) {
        (p.items || []).forEach(function (it) {
            if (it.type === 'speech' && it.speaker) addChar(characters, String(it.speaker));
        });
    });
});

let added = 0;
(batch.cartoons || []).forEach(function (c) {
    if (seen[c.file]) return;
    seen[c.file] = true;
    out.push(JSON.stringify(c));
    added++;
});

fs.writeFileSync(PROGRESS, JSON.stringify({ meta: 'characters', characters: characters }) + '\n' + out.join('\n') + '\n');
console.log('added ' + added + ' cartoons, ' + characters.length + ' characters known');

require(path.join(DIR, 'buildImageIndex.js'));
