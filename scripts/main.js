import {groups} from './channels.js?v=quick-play-1';

const videos = [];

const screen = document.getElementById('screen');
const title = document.getElementById('playing-title');
const status = document.getElementById('play-status');
const previous = document.getElementById('previous');
const next = document.getElementById('next');
const info = document.getElementById('playing-info');
const videoSource = document.getElementById('video-source');
const videoURL = document.getElementById('video-url');
const autoNext = document.getElementById('auto-next');
const settings = document.getElementById('settings');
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

async function playAt(index, {autoplay = true} = {}) {
  if (index < 0 || index >= videos.length) return;
  position = index;
  const {id, name, channel, key, region} = videos[index];
  const version = ++loadVersion;
  player?.destroy();
  player = undefined;
  const params = new URLSearchParams({autoplay: autoplay ? '1' : '0', playsinline: '1', enablejsapi: '1', origin: location.origin, rel: '0'});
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
  videoSource.hidden = false;
  document.getElementById('original').href = url;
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
      onStateChange: (event) => {
        if (version !== loadVersion || !autoNext.checked || event.data !== yt.PlayerState.ENDED) return;
        if (!playAnotherVideo()) {
          if (position + 1 < videos.length) void playAt(position + 1);
          else status.textContent = 'リストの最後です。';
        }
      },
      onError: () => {
        if (version === loadVersion) status.textContent = '埋め込みで再生できない場合は、YouTube で開いてください。';
      },
      onAutoplayBlocked: () => {
        if (version === loadVersion) status.textContent = 'プレーヤーの再生ボタンを押してください。';
      },
    }});
  } catch {
    if (version === loadVersion) status.textContent = '自動送りを利用できません。「次の動画」または YouTube をお試しください。';
  }
}

function playAnotherVideo() {
  const candidates = channelVideos.get(videos[position].key).filter(index => index !== position);
  if (!candidates.length) return false;
  void playAt(candidates[Math.floor(Math.random() * candidates.length)]);
  return true;
}

function renderPlaylist() {
  const {key, channel} = videos[position];
  document.getElementById('playlist-channel').textContent = channel;
  playlistList.replaceChildren(...channelVideos.get(key).map(index => {
    const item = document.createElement('li');
    const button = element('button', 'playlist-video', videos[index].name);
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
  void playAt(channelVideos.get(key)[0]);
  if (expandPlayer.getAttribute('aria-pressed') === 'false') button.scrollIntoView({block: 'nearest'});
}

previous.addEventListener('click', () => void playAt(position - 1));
next.addEventListener('click', () => void playAt(position + 1));
randomVideo.addEventListener('click', playAnotherVideo);
openPlaylist.addEventListener('click', () => {
  renderPlaylist();
  playlist.showModal();
});
expandPlayer.addEventListener('click', () => setExpanded(expandPlayer.getAttribute('aria-pressed') === 'false'));
document.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || settings.open || playlist.open) return;
  if (event.key === 'Escape' && expandPlayer.getAttribute('aria-pressed') === 'true') {
    setExpanded(false);
    return;
  }
  if (event.target.closest('input, select, textarea, [contenteditable]')) return;
  if (event.key === 'j') navigateChannels(1);
  else if (event.key === 'k') navigateChannels(-1);
  else if (event.key === 'r') navigateChannels('random');
  else if (event.key === 'n') playAnotherVideo();
});
document.getElementById('open-settings').addEventListener('click', () => settings.showModal());
document.getElementById('show-info').addEventListener('change', (event) => {
  info.hidden = !event.currentTarget.checked;
});

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const channelList = document.getElementById('channel-list');
const filter = document.getElementById('channel-filter');
const sections = [];

function channelRow([key, channel, uploads], region) {
  const index = videos.length;
  const [, name] = uploads[0];
  channelVideos.set(key, uploads.map(([id, name], offset) => {
    videos.push({id, name, channel, key, region});
    return index + offset;
  }));

  const button = element('button', 'channel-button');
  button.type = 'button';
  button.addEventListener('click', () => {
    if (videos[position].key !== key || !playAnotherVideo()) void playAt(index);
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
  const glyph = element('span', 'channel-play', '▶');
  glyph.setAttribute('aria-hidden', 'true');
  button.append(logo, text, glyph);
  channelButtons.set(key, button);
  channelNotes.set(key, {element: note, initialTitle: name});
  return button;
}

for (const [group, regions] of groups) {
  const section = element('section', 'channel-section');
  section.append(element('h3', 'channel-group-title', group));
  const options = document.createElement('optgroup');
  options.label = group;
  const subsections = [];
  for (const [region, rows] of regions) {
    options.append(new Option(region, region));
    const subsection = element('div', 'channel-subgroup');
    subsection.append(element('h4', 'channel-region-title', region), ...rows.map(row => channelRow(row, region)));
    subsections.push({region, subsection});
    section.append(subsection);
  }
  filter.append(options);
  channelList.append(section);
  sections.push({section, subsections});
}

filter.addEventListener('change', () => {
  for (const {section, subsections} of sections) {
    for (const {region, subsection} of subsections) subsection.hidden = Boolean(filter.value && region !== filter.value);
    section.hidden = subsections.every(({subsection}) => subsection.hidden);
  }
  channelList.scrollTop = 0;
});

void playAt(0, {autoplay: false});
