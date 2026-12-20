/* UA Online — личный плагин Lampa: UAKino, UAFIX, Eneyida (ES5) */
(function () {
  'use strict';
  if (typeof Lampa === 'undefined') return;
  if (window.ua_online_ver >= 7) return;
  window.ua_online_ver = 7;

  // ---------- НАСТРОЙКИ ----------
  // Прокси нужен только в браузере/на ТВ без native-запросов. Пример: 'https://your-proxy.example/'
  // Запрос будет вида PROXY + полный_url. Оставьте '' если не нужен.
  var PROXY = 'https://twilight-term-87c8.20dimon4ikos04.workers.dev/?';

  function getProxy() {
      return Lampa.Storage.get('ua_online_proxy', PROXY) || PROXY;
      var UAFIX_PROXY = 'https://uaonline.duckdns.org:20432/proxy?url=';
  }

  // Селекторы — при смене вёрстки сайта правятся здесь.
  var SOURCES = [
    {
      name: 'UAKino',
      base: 'https://uakino.me',
      search: function (b, q) { return b + '/index.php?do=search&subaction=search&story=' + encodeURIComponent(q); },
      item: '.movie-item, .short-item',
      link: 'a.movie-title, .movie-title a, a.short_title, h2 a'
    },
    {
        name: 'UAFIX',
        base: 'https://uafix.net',
        search: function (b, q) {
            return b + '/index.php?do=search&subaction=search&story=' + encodeURIComponent(q);
        },
        item: '.sres-wrap',
        link: 'a.sres-wrap'
    },
    {
      name: 'Eneyida',
      base: 'https://eneyida.tv',
      search: function (b, q) { return b + '/index.php?do=search&subaction=search&story=' + encodeURIComponent(q); },
      item: 'article.short, .short',
      link: 'a.short_title, h2 a, a'
    }
  ];

  // ---------- СЕТЬ ----------
  function askToken(done) {
    Lampa.Input.edit({ title: 'UAFIX токен', value: '', free: true, nosave: true }, function (v) {
      v = (v || '').trim();
      if (v) Lampa.Storage.set('ua_online_token', v);
      try { Lampa.Controller.toggle('content'); } catch (e) {}
      done && done(!!v);
    });
  }

  function request(url, ok, fail) {
    var net = new Lampa.Reguest();
    var useNative = Lampa.Platform.is('android') || Lampa.Platform.is('apple');
    var fn = useNative ? 'native' : 'silent';
    var params = { dataType: 'text' };
    var full;

    if (/^https:\/\/(www\.)?uafix\.net\//.test(url)) {
      var token = Lampa.Storage.get('ua_online_token', '');
      if (!token) {
        return askToken(function (got) {
          if (got) request(url, ok, fail); else fail && fail();
        });
      }
      full = UAFIX_PROXY + encodeURIComponent(url);
      params.headers = { 'X-Proxy-Token': token };
    } else {
      var proxy = getProxy();
      full = proxy ? proxy + url : url;
    }

    net[fn](full, function (data) {
      ok(typeof data === 'string' ? data : JSON.stringify(data));
    }, function () { fail && fail(); }, false, params);
  }
  function dom(html) { return new DOMParser().parseFromString(html, 'text/html'); }

  function abs(href, base) {
    if (!href) return '';
    if (/^https?:/.test(href)) return href;
    if (href.indexOf('//') === 0) return 'https:' + href;
    return base.replace(/\/$/, '') + (href.charAt(0) === '/' ? '' : '/') + href;
  }

  // ---------- ПОИСК ----------
  var TITLE_SEL = '.short_title, .short-title, .movie-title, .th-title, .poster__title, [class*="title"], h2, h3';
  var BADGE = /^[+\-]?\d+\s|FHD|\b\d{3,4}p\b|серія|сезон/i;

  function clean(t) { return (t || '').replace(/\s+/g, ' ').trim(); }

  function itemTitle(item, a) {
    var cand = [], el = item.querySelector(TITLE_SEL), img = item.querySelector('img');
    if (el) cand.push(clean(el.textContent));
    if (img) cand.push(clean(img.getAttribute('alt')));
    cand.push(clean(a.getAttribute('title')));
    cand.push(clean(a.textContent));
    for (var i = 0; i < cand.length; i++) if (cand[i] && !BADGE.test(cand[i])) return cand[i];
    return cand[0] || '';
  }

  function norm(t) { return (t || '').toLowerCase().replace(/[^a-zа-яіїєґ0-9]+/g, ' ').trim(); }

  function search(src, movie, cb) {
    var q = movie.title || movie.name || movie.original_title;
    var year = parseInt(((movie.release_date || movie.first_air_date || '') + '').slice(0, 4), 10) || 0;
    var names = [norm(movie.title || movie.name), norm(movie.original_title || movie.original_name)].filter(Boolean);

    request(src.search(src.base, q), function (html) {
      var doc = dom(html), out = [], seen = {};
      var items = doc.querySelectorAll(src.item);
      for (var i = 0; i < items.length; i++) {
      var links = items[i].querySelectorAll('a[href]'), a = null;
      
      // Если сама карточка является ссылкой (UAFIX)
      if (items[i].tagName === 'A' && items[i].getAttribute('href')) {
          a = items[i];
      }
      
      for (var k = 0; !a && k < links.length; k++) {
          var h = links[k].getAttribute('href') || '';
          if (/\.html?$|\/\d+-[^\/]+/.test(h)) {
              a = links[k];
              break;
          }
      }
      
      if (!a) a = items[i].querySelector(src.link);
      if (!a) continue;
        var href = abs(a.getAttribute('href'), src.base);
        var title = itemTitle(items[i], a);
        if (!href || !title || seen[href]) continue;
        seen[href] = 1;
        var ym = (items[i].textContent || '').match(/\b(19|20)\d{2}\b/);
        var y = ym ? parseInt(ym[0], 10) : 0;
        var n = norm(title), score = 0;
        names.forEach(function (x) { if (n === x) score += 3; else if (n.indexOf(x) === 0 || x.indexOf(n) === 0) score += 2; else if (n.indexOf(x) >= 0) score += 1; });
        if (year && y === year) score += 2;
        out.push({ title: title + (y ? ' (' + y + ')' : ''), url: href, score: score });
      }
      out.sort(function (p, q2) { return q2.score - p.score; });
      cb(out);
    }, function () { cb(null); });
  }

  // ---------- ПЛЕЕР ----------
  function findIframe(html, base) {
    var doc = dom(html), frames = doc.querySelectorAll('iframe');
    var best = '';
    for (var i = 0; i < frames.length; i++) {
      var s = frames[i].getAttribute('src') || frames[i].getAttribute('data-src') || '';
      if (!s) continue;
      s = abs(s, base);
      if (/ashdi|tortuga|player|embed|vod|moonanime|ua-film/i.test(s)) return s;
      if (!best) best = s;
    }
    return best;
  }

  // Достаёт file из Playerjs: либо строка-ссылка, либо JSON-плейлист
  function extractFile(html) {
    var m = html.match(/file\s*:\s*(['"])(\[[\s\S]*?\])\1/);
    if (m) {
      try { return JSON.parse(m[2].replace(/\\\//g, '/').replace(/\\"/g, '"')); } catch (e) {
        try { return JSON.parse(m[2]); } catch (e2) { /* ниже */ }
      }
    }
    m = html.match(/file\s*:\s*["']([^"']+)["']/);
    return m ? m[1].replace(/\\\//g, '/') : null;
  }

  // "[1080p]url,[720p]url" -> [{title,url}] или просто url
  function qualities(str) {
    var re = /\[([^\]]+)\]\s*(https?:[^\s,]+)/g, m, list = [];
    while ((m = re.exec(str))) list.push({ title: m[1], url: m[2] });
    return list.length ? list : [{ title: 'Відео', url: str }];
  }

  function play(title, str, siblings) {
    var q = qualities(str);
    var url = q[q.length ? 0 : 0].url;
    var video = { title: title, url: url };
    if (q.length > 1) {
      video.quality = {};
      q.forEach(function (x) { video.quality[x.title] = x.url; });
    }
    if (siblings && siblings.length > 1) {
      var pl = siblings.map(function (s) {
        var qq = qualities(s.file);
        return { title: s.title, url: qq[0].url };
      });
      Lampa.Player.playlist(pl);
    }
    Lampa.Player.play(video);
  }

  // Рекурсивный выбор: озвучка -> сезон -> серия (структура определяется данными)
  function browse(node, title, back) {
    if (typeof node === 'string') return play(title, node);
    var leafs = [], folders = [];
    node.forEach(function (n) { (n.folder ? folders : leafs).push(n); });

    var items = node.map(function (n, i) {
      return { title: n.title || ('#' + (i + 1)), index: i };
    });
    Lampa.Select.show({
      title: title,
      items: items,
      onBack: back,
      onSelect: function (a) {
        var n = node[a.index];
        var again = function () { browse(node, title, back); };
        if (n.folder) browse(n.folder, n.title, again);
        else play(n.title, n.file, leafs);
      }
    });
  }

  function openPage(src, item, back) {
    Lampa.Loading.start(function () { Lampa.Loading.stop(); });
    request(item.url, function (html) {
      var frame = findIframe(html, src.base);
      if (!frame) { Lampa.Loading.stop(); return Lampa.Noty.show('Плеєр не знайдено на сторінці'); }
      request(frame, function (fhtml) {
        Lampa.Loading.stop();
        var file = extractFile(fhtml);
        if (!file) return Lampa.Noty.show('Не вдалося розібрати плеєр');
        browse(file, item.title, back);
      }, function () { Lampa.Loading.stop(); Lampa.Noty.show('Помилка плеєра: ' + frame, { time: 10000 }); console.log('UA Online player url:', frame); });
    }, function () { Lampa.Loading.stop(); Lampa.Noty.show('Помилка завантаження сторінки'); });
  }

  // ---------- ГЛАВНЫЙ ПОТОК ----------
  function start(movie) {
    var chooseSource = function () {
      Lampa.Select.show({
        title: 'Онлайн (UA)',
        items: SOURCES.map(function (s, i) { return { title: s.name, index: i }; }),
        onBack: function () { Lampa.Controller.toggle('content'); },
        onSelect: function (a) {
          var src = SOURCES[a.index];
          Lampa.Loading.start(function () { Lampa.Loading.stop(); });
          search(src, movie, function (res) {
            Lampa.Loading.stop();
            if (!res) return Lampa.Noty.show(src.name + ': помилка пошуку');
            if (!res.length) return Lampa.Noty.show(src.name + ': нічого не знайдено');
            var showResults = function () {
              Lampa.Select.show({
                title: src.name,
                items: res.map(function (r, i) { return { title: r.title, index: i }; }),
                onBack: chooseSource,
                onSelect: function (b) { openPage(src, res[b.index], showResults); }
              });
            };
            showResults();
          });
        }
      });
    };
    chooseSource();
  }

  // ---------- КНОПКА В КАРТОЧКЕ ----------
  var ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="10,8 16,12 10,16" fill="currentColor"/></svg>';

  function addButton(e, tries) {
    tries = tries || 0;
    var root = e.object.activity.render();
    if (root.find('.view--ua_online').length) return;

    // класс view--online — штатный для онлайн-источников: по нему Lampa включает кнопку в меню «Джерело»
    var btn = $('<div class="full-start__button selector view--ua_online">' + ICON + '<span>Онлайн (UA)</span></div>');
    btn.on('hover:enter', function () { start(e.data.movie); });

    var torrent = root.find('.view--torrent').first();
    var trailer = root.find('.view--trailer').first();
    var box = root.find('.full-start-new__buttons, .full-start__buttons, .buttons--container').first();

    if (torrent.length) torrent.before(btn);
    else if (trailer.length) trailer.before(btn);
    else if (box.length) box.append(btn);
    else if (tries < 5) return setTimeout(function () { addButton(e, tries + 1); }, 300);
    else return Lampa.Noty.show('UA Online: не знайдено блок кнопок');

    try { if (Lampa.Controller.enabled().name === 'full_start') Lampa.Controller.toggle('full_start'); } catch (err) {}
  }

  var DEBUG = false; // true — показывать диагностику при открытии карточки

  function init() {
    Lampa.Listener.follow('full', function (e) {
      var render = null, info = '';
      try {
        render = e.object.activity.render();
        info = ' torrent=' + render.find('.view--torrent').length +
               ' trailer=' + render.find('.view--trailer').length +
               ' buttons=' + render.find('.full-start__button').length;
      } catch (err) { info = ' render-error'; }
      if (DEBUG) Lampa.Noty.show('UA v6: ' + e.type + info, { time: 6000 });

      if (e.type === 'complite' || e.type === 'complete') {
        try { addButton(e); } catch (err) {
          console.log('UA Online: button error', err);
          if (DEBUG) Lampa.Noty.show('UA Online помилка: ' + (err && err.message));
        }
      }
    });
    console.log('UA Online v6: loaded');
    setTimeout(function () { Lampa.Noty.show('UA Online v7 завантажено', { time: 6000 }); }, 1000);
  }

  if (window.appready) init();
  else Lampa.Listener.follow('app', function (e) { if (e.type === 'ready') init(); });
})();
