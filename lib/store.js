'use strict';
const fs = require('fs');
const path = require('path');

const rootDir = path.join(__dirname, '..');
const dataDir = path.join(rootDir, 'data');
const projectsFile = path.join(dataDir, 'projects.json');
const settingsFile = path.join(dataDir, 'settings.json');

function ensureDataDir() {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
}

function readJson(file, fallback) {
  ensureDataDir();
  try {
    if (!fs.existsSync(file)) {
      writeJson(file, fallback);
      return Array.isArray(fallback) ? [...fallback] : { ...fallback };
    }
    const raw = fs.readFileSync(file, 'utf8').trim();
    if (!raw) return Array.isArray(fallback) ? [...fallback] : { ...fallback };
    return JSON.parse(raw);
  } catch (_) {
    return Array.isArray(fallback) ? [...fallback] : { ...fallback };
  }
}

function writeJson(file, value) {
  ensureDataDir();
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function loadProjects() {
  const data = readJson(projectsFile, []);
  return Array.isArray(data) ? data : [];
}

function saveProjects(projects) {
  writeJson(projectsFile, projects);
}

function addProject(project) {
  const projects = loadProjects();
  projects.unshift(project);
  saveProjects(projects);
  return project;
}

function updateProject(id, patch) {
  const projects = loadProjects();
  const idx = projects.findIndex((p) => p.id === id);
  if (idx === -1) return null;
  projects[idx] = { ...projects[idx], ...patch };
  saveProjects(projects);
  return projects[idx];
}

function loadSettings() {
  const defaults = {
    rubikaChatId: process.env.RUBIKA_CHAT_ID || '',
    rubikaOffsetId: null,
    botUsername: '',
    botName: '',
  };
  const data = readJson(settingsFile, defaults);
  return { ...defaults, ...(data && typeof data === 'object' ? data : {}) };
}

function saveSettings(patch) {
  const current = loadSettings();
  const next = { ...current, ...patch };
  writeJson(settingsFile, next);
  return next;
}

module.exports = {
  loadProjects,
  saveProjects,
  addProject,
  updateProject,
  loadSettings,
  saveSettings,
};
