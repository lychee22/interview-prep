import { readFileSync, writeFileSync } from 'node:fs';

// 以「刘丽芝 tel-19849189130 前端开发工程师 (2).pdf」为版式参照的简历构建脚本（完整复刻，2 页）
const SRC = 'resume-output/刘丽芝-前端开发工程师-AIAgent方向-2026.11.05.html';
const CSS = 'resume-onepage/_ref-style.css';
const TPL = 'resume-onepage/_ref-body.html';
const PHOTO = 'resume-onepage/_ref/photo.jpg';
const BANNER = 'resume-onepage/_ref/banner-white.png';
const OUT = 'resume-onepage/刘丽芝-前端开发工程师-参照版式.html';

const html = readFileSync(SRC, 'utf8');
const css = readFileSync(CSS, 'utf8');
const tpl = readFileSync(TPL, 'utf8');
const photoB64 = readFileSync(PHOTO).toString('base64');
const bannerB64 = readFileSync(BANNER).toString('base64');

// 1. 复用原文件骨架：<head> 内的工具栏样式 + 尾部编辑器脚本
const iMain = html.indexOf('<main class="sheet print-sheet"');
const iScript = html.indexOf('<script>', iMain);
if (iMain < 0 || iScript < 0) throw new Error('定位 main/script 失败');
const prefix = html.slice(0, iMain);
const tail = html.slice(iScript);

const photoImg = `<img class="profile-photo" alt="证件照" src="data:image/jpeg;base64,${photoB64}">`;
const bannerUrl = `data:image/png;base64,${bannerB64}`;

const body = tpl.replaceAll('@@PHOTO@@', photoImg);
const style = css.replaceAll('@@BANNER@@', bannerUrl);

const titleNew = '<title>刘丽芝-前端开发工程师 · 简历</title>';
const outHtml = prefix
  .replace(/<title>[\s\S]*?<\/title>/, titleNew)
  .replace(/<style>\s*@import url\("https:\/\/fonts\.googleapis\.com[^<]*<\/style>/, `<style>\n${style}\n</style>`)
  + '<main class="sheet print-sheet" contenteditable="true" data-fit-overflow="true">\n'
  + body + '\n</main>\n' + tail;

writeFileSync(OUT, outHtml);
console.log('written:', OUT, outHtml.length, 'chars');
