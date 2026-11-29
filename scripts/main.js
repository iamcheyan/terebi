const labels = {news: 'ニュース', shows: '番組・予告', local: '地域・特集'};
// Channel names identify the original uploaders. Titles are short editorial summaries.
const videos = [
  ['L8lRNPNhdYc', '氷に残る地球の過去を探る', 'HBC北海道放送', 'local', '北海道', 'ice'],
  ['P5b4QOb3-TY', 'ご当地カレーと秋の皇居、週末の風景', 'FNNプライムオンライン', 'news', '全国', 'red'],
  ['0uZbPkQBf30', '「新美の巨人たち」予告', 'テレ東公式 TV TOKYO', 'shows', '全国', 'sand'],
  ['_MOE1sxGptQ', '信州のものづくりを訪ねて', 'SBC信越放送', 'local', '長野', 'moss'],
  ['n0XmwXYmyNY', '札幌の交通を変える環状道路計画', 'HTB Hokkaido News', 'news', '北海道', 'ice'],
  ['Y5yYGCO9xmE', '「私の幸福時間」福島県・鶏の卵', 'テレビ朝日公式チャンネル', 'shows', '福島', 'sand'],
  ['w3YPewMBtJA', '藍染めを支える「すくも」づくり', 'ABCテレビニュース', 'local', '徳島', 'ink'],
  ['mCZNcGWvILM', '魚沼の冬野菜「雪あまキャベツ」', 'TeNY新潟一番ニュース', 'news', '新潟', 'moss'],
  ['XU_w-0jG-NA', '「ハマナビ」ハマのプロフェッショナル', 'tvkテレビ神奈川', 'shows', '神奈川', 'ink'],
  ['bCA5BOBZuXs', '福岡の地下鉄で一日駅長に', 'FBS福岡放送ニュース', 'news', '福岡', 'red'],
  ['pnq-RntkXQ8', '「相葉◎×部」いきなりごちそう部の予告', 'フジテレビ公式', 'shows', '全国', 'moss'],
  ['faAMrFxNA_U', '家族で日本を巡る「旅育」', 'ABCテレビニュース', 'local', '近畿', 'sand'],
];

const screen = document.getElementById('screen');
const title = document.getElementById('playing-title');
const status = document.getElementById('play-status');
const previous = document.getElementById('previous');
const next = document.getElementById('next');
const info = document.getElementById('playing-info');
const autoNext = document.getElementById('auto-next');
const settings = document.getElementById('settings');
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

async function playAt(index, {autoplay = true, reveal = false} = {}) {
  if (index < 0 || index >= videos.length) return;
  position = index;
  const [id, name, channel, genre, region] = videos[index];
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
  document.getElementById('playing-channel').textContent = `${channel} · ${region} · ${labels[genre]}`;
  document.getElementById('original').href = watchURL(id);
  status.textContent = '';
  previous.disabled = index === 0;
  next.disabled = index === videos.length - 1;
  for (const [channelName, button] of channelButtons) {
    if (channelName === channel) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
    const {element, initialTitle} = channelNotes.get(channelName);
    element.textContent = channelName === channel ? name : initialTitle;
  }
  if (reveal) screen.scrollIntoView({block: 'nearest'});
  try {
    const yt = await loadPlayerAPI();
    if (version !== loadVersion) return;
    player = new yt.Player(frame, {events: {
      onStateChange: (event) => {
        if (version !== loadVersion || !autoNext.checked || event.data !== yt.PlayerState.ENDED) return;
        if (position + 1 < videos.length) void playAt(position + 1);
        else status.textContent = 'リストの最後です。';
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

previous.addEventListener('click', () => void playAt(position - 1));
next.addEventListener('click', () => void playAt(position + 1));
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
for (const [index, [, name, channel, , region, theme]] of videos.entries()) {
  if (channelButtons.has(channel)) continue;
  const button = element('button', 'channel-button');
  button.type = 'button';
  button.addEventListener('click', () => void playAt(index, {reveal: true}));
  const marker = element('span', `channel-marker ${theme}`, region);
  marker.setAttribute('aria-hidden', 'true');
  const text = element('span', 'channel-text');
  const note = element('span', 'channel-note', name);
  text.append(element('span', 'channel-name', channel), note);
  const glyph = element('span', 'channel-play', '▶');
  glyph.setAttribute('aria-hidden', 'true');
  button.append(marker, text, glyph);
  channelButtons.set(channel, button);
  channelNotes.set(channel, {element: note, initialTitle: name});
  channelList.append(button);
}
void playAt(0, {autoplay: false});
