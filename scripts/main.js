import {groups} from './channels.js?v=chiii-fanart-2';
import {groups as customGroups} from './custom-channels.js?v=chiii-fanart-2';

const videos = [];

const screen = document.getElementById('screen');
const title = document.getElementById('playing-title');
const status = document.getElementById('play-status');
const previous = document.getElementById('previous');
const next = document.getElementById('next');
const info = document.getElementById('playing-info');
const videoURL = document.getElementById('video-url');
const autoNext = document.getElementById('auto-next');
const settings = document.getElementById('settings');
const filterPanel = document.getElementById('filter-panel');
const settingsTrigger = document.getElementById('open-settings');
const playlist = document.getElementById('playlist');
const playlistList = document.getElementById('playlist-list');
const randomVideo = document.getElementById('random-video');
const openPlaylist = document.getElementById('open-playlist');
const expandPlayer = document.getElementById('expand-player');
const channelVideos = new Map();
const channelButtons = new Map();
const channelNotes = new Map();
let position = 0;
let player;
let playerAPI;
let loadVersion = 0;
let playbackTimer;
let resumeTime = 0;
let wasPlaying = false;
const PLAYBACK_KEY = 'terebi-current-playback';
const HISTORY_KEY = 'terebi-play-history';
const RECENT_LIMIT = 20;
const recentVideoIds = [];
const playedThisCycle = new Set();

try {
  const stored = JSON.parse(localStorage.getItem(HISTORY_KEY) || '{}');
  const recent = Array.isArray(stored) ? stored : stored.recent;
  if (Array.isArray(recent)) recentVideoIds.push(...recent.filter(id => typeof id === 'string').slice(0, RECENT_LIMIT));
  const cycle = Array.isArray(stored) ? stored : stored.cycle;
  if (Array.isArray(cycle)) for (const id of cycle) if (typeof id === 'string') playedThisCycle.add(id);
  // Merge the earlier recent-only format during migration.
  for (const id of recentVideoIds) playedThisCycle.add(id);
} catch {
  // The default still works when browser storage is blocked or malformed.
}

function savePlaybackHistory() {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify({recent: recentVideoIds, cycle: [...playedThisCycle]}));
  } catch {
    // Random selection still avoids repeats until this page is closed.
  }
}

function rememberVideo(id) {
  const previous = recentVideoIds.indexOf(id);
  if (previous !== -1) recentVideoIds.splice(previous, 1);
  recentVideoIds.unshift(id);
  recentVideoIds.length = Math.min(recentVideoIds.length, RECENT_LIMIT);
  playedThisCycle.add(id);
  savePlaybackHistory();
}

function pickUnwatchedVideo(pool, {avoidCurrent = false} = {}) {
  const currentId = videos[position]?.id;
  const available = videos.map((_, index) => index);
  let candidates = pool.filter(index => !playedThisCycle.has(videos[index].id) && (!avoidCurrent || videos[index].id !== currentId));
  if (!candidates.length) {
    // Preserve the chosen channel when it still has unseen episodes; otherwise use any unseen channel.
    candidates = available.filter(index => !playedThisCycle.has(videos[index].id) && (!avoidCurrent || videos[index].id !== currentId));
  }
  if (!candidates.length) {
    // Every listed video has played; begin another cycle without immediately repeating the current one.
    playedThisCycle.clear();
    if (currentId) playedThisCycle.add(currentId);
    savePlaybackHistory();
    candidates = pool.filter(index => !avoidCurrent || videos[index].id !== currentId);
    if (!candidates.length) candidates = available.filter(index => videos[index].id !== currentId);
  }
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];
  return chosen;
}

function readSavedPlayback() {
  try {
    const value = JSON.parse(localStorage.getItem(PLAYBACK_KEY) || 'null');
    if (value && typeof value.videoId === 'string' && Number.isFinite(value.currentTime) && value.currentTime >= 0) return value;
  } catch {
    // Ignore an unavailable or malformed local playback position.
  }
  return null;
}

function savePlaybackState() {
  const video = videos[position];
  if (!video) return;
  try {
    if (player && typeof player.getCurrentTime === 'function') {
      const time = player.getCurrentTime();
      if (Number.isFinite(time) && time >= 0) resumeTime = time;
    }
    localStorage.setItem(PLAYBACK_KEY, JSON.stringify({videoId: video.id, currentTime: resumeTime, wasPlaying}));
  } catch {
    // Continue playback when local storage is unavailable.
  }
}

window.addEventListener('pagehide', savePlaybackState);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') savePlaybackState();
});

const watchURL = (id) => `https://www.youtube.com/watch?v=${id}`;

function loadPlayerAPI() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!playerAPI) {
    playerAPI = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timeout = setTimeout(fail, 12000);
      function fail() {
        clearTimeout(timeout);
        script.remove();
        playerAPI = undefined;
        reject(new Error('YouTube IFrame API unavailable'));
      }
      window.onYouTubeIframeAPIReady = () => {
        clearTimeout(timeout);
        resolve(window.YT);
      };
      script.onerror = fail;
      script.src = 'https://www.youtube.com/iframe_api';
      document.head.append(script);
    });
  }
  return playerAPI;
}

async function playAt(index, {autoplay = true, startSeconds = 0} = {}) {
  if (index < 0 || index >= videos.length) return;
  if (player) savePlaybackState();
  clearInterval(playbackTimer);
  playbackTimer = undefined;
  const version = ++loadVersion;
  player?.destroy();
  player = undefined;
  position = index;
  resumeTime = Math.max(0, Number(startSeconds) || 0);
  wasPlaying = autoplay;
  const {id, name, channel, key, region} = videos[index];
  savePlaybackState();
  const params = new URLSearchParams({autoplay: autoplay ? '1' : '0', playsinline: '1', enablejsapi: '1', origin: location.origin, rel: '0'});
  if (resumeTime > 0) params.set('start', String(Math.floor(resumeTime)));
  const frame = document.createElement('iframe');
  frame.id = `youtube-player-${version}`;
  frame.src = `https://www.youtube-nocookie.com/embed/${id}?${params}`;
  frame.title = `${name} — YouTube プレーヤー`;
  frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  frame.allowFullscreen = true;
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  screen.replaceChildren(frame);
  title.textContent = name;
  title.title = name;
  document.getElementById('playing-channel').textContent = `${channel} · ${region}`;
  const url = watchURL(id);
  videoURL.href = videoURL.textContent = url;
  status.textContent = '';
  previous.disabled = index === 0;
  next.disabled = index === videos.length - 1;
  randomVideo.disabled = channelVideos.get(key).length < 2;
  openPlaylist.disabled = false;
  if (playlist.open) renderPlaylist();
  for (const [channelKey, button] of channelButtons) {
    if (channelKey === key) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
    const {element: note, initialTitle} = channelNotes.get(channelKey);
    note.textContent = channelKey === key ? name : initialTitle;
  }
  try {
    const yt = await loadPlayerAPI();
    if (version !== loadVersion) return;
    player = new yt.Player(frame, {events: {
      onReady: (event) => {
        if (version !== loadVersion) return;
        if (resumeTime > 0) event.target.seekTo(resumeTime, true);
        if (autoplay) event.target.playVideo();
        playbackTimer = window.setInterval(savePlaybackState, 1000);
      },
      onStateChange: (event) => {
        if (version !== loadVersion) return;
        if (event.data === yt.PlayerState.PLAYING) {
          status.textContent = '';
          wasPlaying = true;
          rememberVideo(id);
          savePlaybackState();
          return;
        }
        if (event.data === yt.PlayerState.PAUSED) {
          wasPlaying = false;
          savePlaybackState();
          return;
        }
        if (event.data === yt.PlayerState.ENDED) {
          wasPlaying = false;
          resumeTime = 0;
          savePlaybackState();
          if (autoNext.getAttribute('aria-checked') === 'true' && !playAnotherVideo()) status.textContent = '再生できる動画がありません。';
        }
      },
      onError: () => {
        if (version === loadVersion) status.textContent = '埋め込みで再生できない場合は、YouTube で開いてください。';
      },
      onAutoplayBlocked: () => {
        if (version === loadVersion) {
          wasPlaying = false;
          savePlaybackState();
          status.textContent = '前回の再生位置で停止しています。再生ボタンを押してください。';
        }
      },
    }});
  } catch {
    if (version === loadVersion) {
      wasPlaying = false;
      savePlaybackState();
      status.textContent = '自動送りを利用できません。「次の動画」または YouTube をお試しください。';
    }
  }
}

function playAnotherVideo() {
  const channelPool = channelVideos.get(videos[position].key);
  const pool = channelPool.length > 1 ? channelPool : videos.map((_, index) => index);
  if (pool.length < 2) return false;
  void playAt(pickUnwatchedVideo(pool, {avoidCurrent: true}));
  return true;
}

function renderPlaylist() {
  const {key, channel} = videos[position];
  document.getElementById('playlist-channel').textContent = channel;
  playlistList.replaceChildren(...channelVideos.get(key).map(index => {
    const item = document.createElement('li');
    const button = element('button', 'ui-button playlist-video', videos[index].name);
    button.type = 'button';
    if (index === position) button.setAttribute('aria-current', 'true');
    button.addEventListener('click', () => {
      playlist.close();
      void playAt(index);
    });
    item.append(button);
    return item;
  }));
}

function setExpanded(expanded) {
  document.body.classList.toggle('player-expanded', expanded);
  expandPlayer.setAttribute('aria-pressed', String(expanded));
  expandPlayer.textContent = expanded ? '画面を戻す' : '画面を拡大';
}

function navigateChannels(direction) {
  const visible = [...channelButtons].filter(([, button]) => !button.closest('[hidden]'));
  if (!visible.length) return;
  const current = visible.findIndex(([key]) => key === videos[position].key);
  let target;
  if (direction === 'random') {
    const candidates = visible.filter((_, index) => index !== current);
    if (!candidates.length) return;
    target = candidates[Math.floor(Math.random() * candidates.length)];
  } else {
    target = visible[current < 0 ? (direction > 0 ? 0 : visible.length - 1) : (current + direction + visible.length) % visible.length];
  }
  const [key, button] = target;
  const pool = channelVideos.get(key);
  void playAt(pickUnwatchedVideo(pool, {avoidCurrent: true}));
  if (expandPlayer.getAttribute('aria-pressed') === 'false') button.scrollIntoView({block: 'nearest'});
}

function addSettingsAction(button, action) {
  button.addEventListener('click', () => {
    settings.close();
    action();
  });
}
addSettingsAction(previous, () => void playAt(position - 1));
addSettingsAction(next, () => void playAt(position + 1));
addSettingsAction(randomVideo, playAnotherVideo);
addSettingsAction(openPlaylist, () => {
  renderPlaylist();
  playlist.showModal();
});
addSettingsAction(expandPlayer, () => setExpanded(expandPlayer.getAttribute('aria-pressed') === 'false'));
function togglePlayback() {
  if (!player || typeof player.getPlayerState !== 'function') return;
  const state = player.getPlayerState();
  if (state === 1 || state === 3) player.pauseVideo();
  else player.playVideo();
}

document.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
  if (event.key !== ' ' && event.code !== 'Space') return;
  if (settings.open || playlist.open || filterPanel.open) return;
  if (event.target.closest('input, textarea, select, [contenteditable]')) return;
  event.preventDefault();
  togglePlayback();
});
function bindSwitch(button, onChange = () => {}) {
  button.addEventListener('click', () => {
    const checked = button.getAttribute('aria-checked') !== 'true';
    button.setAttribute('aria-checked', String(checked));
    onChange(checked);
  });
}
settingsTrigger.addEventListener('click', () => settings.showModal());
bindSwitch(document.getElementById('show-info'), checked => { info.hidden = !checked; });
bindSwitch(autoNext);

for (const panel of [settings, playlist, filterPanel]) {
  panel.querySelector('[data-close]').addEventListener('click', () => panel.close());
  const outside = event => {
    const {left, right, top, bottom} = panel.getBoundingClientRect();
    return event.target === panel && (event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom);
  };
  let pressedBackdrop = false;
  panel.addEventListener('pointerdown', event => { pressedBackdrop = outside(event); });
  panel.addEventListener('click', event => {
    if (pressedBackdrop && outside(event)) panel.close();
    pressedBackdrop = false;
  });
  panel.addEventListener('close', () => { pressedBackdrop = false; });
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const channelList = document.getElementById('channel-list');
const filter = document.getElementById('channel-filter');
const filterOptions = document.getElementById('filter-options');
const filterChoices = new Map();
const sections = [];
let selectedRegion = '';

function channelRow([key, channel, uploads], region) {
  const index = videos.length;
  const [, name] = uploads[0];
  channelVideos.set(key, uploads.map(([id, name], offset) => {
    videos.push({id, name, channel, key, region});
    return index + offset;
  }));

  const button = element('button', 'ui-button channel-button');
  button.type = 'button';
  button.addEventListener('click', () => {
    if (videos[position].key !== key) void playAt(pickUnwatchedVideo(channelVideos.get(key)));
    else playAnotherVideo();
  });
  const logo = element('img', 'channel-logo');
  logo.alt = '';
  logo.src = `static/channels/${key}.jpg`;
  logo.width = logo.height = 40;
  logo.loading = 'lazy';
  logo.decoding = 'async';
  const text = element('span', 'channel-text');
  const note = element('span', 'channel-note', name);
  text.append(element('span', 'channel-name', channel), note);
  button.append(logo, text);
  channelButtons.set(key, button);
  channelNotes.set(key, {element: note, initialTitle: name});
  return button;
}

function makeFilterChoice(value, label = value) {
  const choice = element('button', 'ui-button filter-choice', label);
  choice.type = 'button';
  choice.setAttribute('aria-pressed', String(value === selectedRegion));
  choice.addEventListener('click', () => {
    selectedRegion = value;
    document.getElementById('filter-value').textContent = label;
    for (const [optionValue, button] of filterChoices) button.setAttribute('aria-pressed', String(optionValue === value));
    for (const {section, subsections} of sections) {
      for (const entry of subsections) entry.subsection.hidden = Boolean(value && entry.filterValue !== value);
      section.hidden = subsections.every(({subsection}) => subsection.hidden);
    }
    channelList.scrollTop = 0;
    filterPanel.close();
  });
  filterChoices.set(value, choice);
  return choice;
}

filterOptions.append(makeFilterChoice('', 'すべての系列・地域'));
for (const [group, regions] of [...groups, ...customGroups]) {
  const section = element('section', 'channel-section');
  section.append(element('h3', 'channel-group-title', group));
  const options = element('div', 'filter-group');
  options.append(element('h3', 'ui-label', group));
  const subsections = [];
  for (const [region, rows] of regions) {
    const filterValue = `${group} / ${region}`;
    options.append(makeFilterChoice(filterValue, filterValue));
    const subsection = element('div', 'channel-subgroup');
    subsection.append(element('h4', 'channel-region-title', region), ...rows.map(row => channelRow(row, region)));
    subsections.push({filterValue, subsection});
    section.append(subsection);
  }
  filterOptions.append(options);
  channelList.append(section);
  sections.push({section, subsections});
}

function placeFilter() {
  const rect = filter.getBoundingClientRect();
  const below = window.innerHeight - rect.bottom - 14;
  const above = rect.top - 14;
  const flip = below < 320 && above > below;
  filterPanel.style.setProperty('--filter-left', `${rect.left}px`);
  filterPanel.style.setProperty('--filter-width', `${rect.width}px`);
  filterPanel.style.setProperty('--filter-top', flip ? 'auto' : `${rect.bottom + 6}px`);
  filterPanel.style.setProperty('--filter-bottom', flip ? `${window.innerHeight - rect.top + 6}px` : 'auto');
  filterPanel.style.setProperty('--filter-space', `${Math.max(0, flip ? above : below)}px`);
}
filter.addEventListener('click', () => {
  placeFilter();
  filterPanel.showModal();
  filter.setAttribute('aria-expanded', 'true');
  filterChoices.get(selectedRegion).focus();
});
filterPanel.addEventListener('close', () => filter.setAttribute('aria-expanded', 'false'));
window.addEventListener('resize', () => { if (filterPanel.open) placeFilter(); });

const savedPlayback = readSavedPlayback();
const resumeIndex = savedPlayback ? videos.findIndex(video => video.id === savedPlayback.videoId) : -1;
void playAt(resumeIndex >= 0 ? resumeIndex : 0, {
  autoplay: resumeIndex >= 0 && savedPlayback.wasPlaying === true,
  startSeconds: resumeIndex >= 0 ? savedPlayback.currentTime : 0,
});
