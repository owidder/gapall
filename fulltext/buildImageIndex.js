#!/usr/bin/env node
// Builds fulltext/image-index.json + fulltext/image-index.html + fulltext/sitemap.xml
// from fulltext/image-index.progress.jsonl (one JSON record per line; a line
// {"meta":"characters","characters":[...]} holds the character registry).
// This file lives in fulltext/, next to node/ (images) and angular/ (viewer),
// so all generated links are relative: ../node/images/..., ../angular/index.html#...
'use strict';
const fs = require('fs');
const path = require('path');

const DIR = __dirname;
const PROGRESS = path.join(DIR, 'image-index.progress.jsonl');
const OUT_JSON = path.join(DIR, 'image-index.json');
const OUT_HTML = path.join(DIR, 'image-index.html');
const OUT_SITEMAP = path.join(DIR, 'sitemap.xml');
const SITE = 'https://owidder.github.io/gapall';
const IMG_PREFIX = '../node/images/';

function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const lines = fs.readFileSync(PROGRESS, 'utf8').split('\n').filter(function (l) { return l.trim().length > 0; });
let characters = [];
const cartoons = [];
lines.forEach(function (line) {
    const rec = JSON.parse(line);
    if (rec.meta === 'characters') { characters = rec.characters; return; }
    cartoons.push(rec);
});

const charLabel = {};
characters.forEach(function (c) { charLabel[c.id] = c.label; });
function label(id) {
    id = String(id);
    const uncertain = id.endsWith('?');
    const clean = uncertain ? id.slice(0, -1) : id;
    return (charLabel[clean] || clean) + (uncertain ? '?' : '');
}

function viewUrl(date) {
    return '../angular/index.html#/onepic?date=' + encodeURIComponent(date);
}

function flatText(rec) {
    const parts = [];
    if (rec.header) parts.push(rec.header);
    (rec.panels || []).forEach(function (p) {
        p.items.forEach(function (it) { if (it.text) parts.push(it.text); });
    });
    if (rec.caption) parts.push(rec.caption);
    (rec.other || []).forEach(function (o) { parts.push(o); });
    return parts.join(' ');
}

const outCartoons = cartoons.map(function (rec) {
    return {
        file: IMG_PREFIX + rec.file,
        title: rec.title,
        date: rec.date,
        viewUrl: viewUrl(rec.date),
        alt: flatText(rec),
        header: rec.header || null,
        caption: rec.caption || null,
        other: rec.other || [],
        panels: rec.panels || []
    };
});

fs.writeFileSync(OUT_JSON, JSON.stringify({ characters: characters, cartoons: outCartoons }, null, 2));

let html = '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n' +
    '<title>Geek &amp; Poke - full-text index</title>\n' +
    '<meta name="description" content="Full-text index of the Geek & Poke cartoons in this repo, with transcripts and speaker attribution.">\n' +
    '<style>\n' +
    'body{font-family:sans-serif;max-width:60em;margin:2em auto;padding:0 1em;line-height:1.4}\n' +
    'figure.cartoon{border-top:1px solid #ccc;padding:1em 0}\n' +
    'figure.cartoon img{max-width:100%;height:auto}\n' +
    '.transcript{margin:.5em 0}\n' +
    'section.panel{margin:.5em 0;padding-left:1em;border-left:3px solid #eee}\n' +
    'p.speech{margin:.2em 0}\n' +
    'span.speaker{font-weight:bold}\n' +
    'p.caption,p.header{font-style:italic;color:#555}\n' +
    'p.other{font-size:.85em;color:#777}\n' +
    'p.meta{font-size:.85em;color:#777}\n' +
    'section.year{margin-top:2em}\n' +
    'section.month{margin-top:1.2em}\n' +
    'section.year>h2{border-bottom:2px solid #999;margin-bottom:.2em}\n' +
    'section.month>h3{color:#555;margin-bottom:.2em}\n' +
    '</style>\n</head>\n<body>\n' +
    '<h1>Geek &amp; Poke - full-text index</h1>\n' +
    '<p>Transcripts of all ' + cartoons.length + ' cartoons in <code>node/images/</code>, read visually from the images. ' +
    'Each entry links to the cartoon in the <a href="../angular/index.html">gapall viewer</a>.</p>\n';

const MONTHS = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function dateParts(d) {
    const m = String(d || '').match(/^(\d+)\/(\d+)(?:\/(\d+))?$/);
    if (!m) return [0, 0, 0];
    return [Number(m[1]), Number(m[2]), Number(m[3] || 0)];
}

// Newest first: year desc, month desc, day desc.
const sorted = cartoons.slice().sort(function (a, b) {
    const da = dateParts(a.date), db = dateParts(b.date);
    for (let i = 0; i < 3; i++) { if (db[i] !== da[i]) return db[i] - da[i]; }
    return a.file < b.file ? 1 : -1;
});

function emitFigure(rec) {
    const id = rec.file.replace(/\.jpeg$/, '');
    html += '\n<figure class="cartoon" id="' + esc(id) + '">\n  <figcaption>\n' +
        '    <h2>' + esc(rec.title) + '</h2>\n' +
        '    <p class="meta">' + esc(rec.date) + ' &middot; <a href="' + esc(viewUrl(rec.date)) + '">view cartoon</a></p>\n' +
        '  </figcaption>\n' +
        '  <a href="' + esc(viewUrl(rec.date)) + '"><img src="' + IMG_PREFIX + esc(rec.file) + '" alt="' + esc(flatText(rec)) + '" loading="lazy"></a>\n' +
        '  <div class="transcript">\n';
    if (rec.header) html += '    <p class="header">' + esc(rec.header) + '</p>\n';
    (rec.panels || []).forEach(function (p) {
        html += '    <section class="panel" data-row="' + p.row + '" data-col="' + p.col + '">\n';
        p.items.forEach(function (it) {
            if (it.type === 'speech') {
                html += '      <p class="speech"><span class="speaker">' + esc(label(it.speaker)) + ':</span> ' + esc(it.text) + '</p>\n';
            } else if (it.type === 'caption') {
                html += '      <p class="caption">' + esc(it.text) + '</p>\n';
            } else {
                html += '      <p class="other">' + esc(it.text) + '</p>\n';
            }
        });
        html += '    </section>\n';
    });
    if (rec.caption) html += '    <p class="caption">' + esc(rec.caption) + '</p>\n';
    (rec.other || []).forEach(function (o) { html += '    <p class="other">' + esc(o) + '</p>\n'; });
    html += '  </div>\n</figure>\n';
}

let lastYear = null, lastMonth = null;
sorted.forEach(function (rec) {
    const p = dateParts(rec.date);
    if (p[0] !== lastYear) {
        if (lastMonth !== null) { html += '</section>\n'; lastMonth = null; }
        if (lastYear !== null) html += '</section>\n';
        html += '\n<section class="year" id="y' + p[0] + '">\n<h2>' + p[0] + '</h2>\n';
        lastYear = p[0];
    }
    if (p[1] !== lastMonth) {
        if (lastMonth !== null) html += '</section>\n';
        html += '<section class="month" id="y' + p[0] + '-m' + p[1] + '">\n<h3>' + p[0] + ' ' + (MONTHS[p[1]] || 'Unknown') + '</h3>\n';
        lastMonth = p[1];
    }
    emitFigure(rec);
});
if (lastMonth !== null) html += '</section>\n';
if (lastYear !== null) html += '</section>\n';

html += '</body>\n</html>\n';
fs.writeFileSync(OUT_HTML, html);

fs.writeFileSync(OUT_SITEMAP, '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    '  <url><loc>' + SITE + '/fulltext/image-index.html</loc></url>\n' +
    '</urlset>\n');

console.log('wrote image-index.json, image-index.html, sitemap.xml (' + cartoons.length + ' cartoons)');
