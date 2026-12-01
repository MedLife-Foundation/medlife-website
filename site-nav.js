(() => {
  // Singleton guard: the global header must be built once even if this script
  // is accidentally included more than once by a legacy page or middleware.
  if (window.__MEDLIFE_GLOBAL_NAV_INITIALIZED__) return;
  window.__MEDLIFE_GLOBAL_NAV_INITIALIZED__ = true;

  const baseItems = [
    ['/', 'الرئيسية', 'home', 0],
    ['/about-medlife', 'عن المؤسسة', 'about', 10],
    ['/#programs', 'مجالات العمل', 'programs', 20],
    ['/articles', 'المقالات', 'articles', 30],
    ['/forum-v3', 'المنتدى', 'forum', 40],
    ['/gallery', 'الصور', 'gallery', 50],
    ['/initiatives-gallery', 'مبادرات وأنشطة ميدلايف', 'activities', 60],
    ['/occasions', 'المناسبات', 'occasions', 65],
    ['/support', 'صندوق الدعم', 'support', 70],
    ['/contact', 'تواصل معنا', 'contact', 80]
  ];
  const joinItem = ['/join-options', 'تطوّع معنا', 'join'];
  const memberItem = ['/login', 'دخول الأعضاء', 'member'];
  const relatedPages = new Map([
    ['/about-medlife-foundation', 'about'],
    ['/forum', 'forum'], ['/forum-v2', 'forum'],
    ['/support-request', 'support'], ['/support-donation', 'support'], ['/member-join', 'support'],
    ['/join-us', 'join'], ['/joinwithus', 'join'], ['/current-member', 'join'],
    ['/medical-consultations', 'programs'], ['/contact-page', 'contact'],
    ['/forgot-password', 'member'], ['/reset-password', 'member'], ['/members', 'member']
  ]);

  function canonicalPath(pathname) {
    return pathname.toLowerCase().replace(/\/+$/, '').replace(/\.html$/, '').replace(/\/index$/, '') || '/';
  }

  const currentPath = canonicalPath(location.pathname);

  function navigationUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return null;
    try {
      const url = new URL(value, location.origin);
      return url.origin === location.origin && /^https?:$/.test(url.protocol) ? url : null;
    } catch {
      return null;
    }
  }

  function itemPath(href) {
    const url = navigationUrl(href);
    return url ? canonicalPath(url.pathname) + url.hash : '';
  }

  async function loadManagedItems() {
    try {
      const response = await fetch('/api/management?resource=content&content_type=page&limit=50', {
        headers: {Accept: 'application/json'},
        cache: 'no-store'
      });
      if (!response.ok) return [];
      // This endpoint reads the published content projection.
      const {data} = await response.json();
      if (!Array.isArray(data)) return [];
      const seen = new Set([...baseItems, joinItem, memberItem].map(([href]) => itemPath(href)));
      const reservedKeys = new Set([...baseItems, joinItem, memberItem].map(([, , key]) => key));
      const managed = [];
      for (const page of data) {
        const nav = page?.metadata?.nav;
        if (nav?.show_main !== true || (page.status && page.status !== 'published')) continue;
        const url = navigationUrl(page.public_url);
        const key = String(page.slug || '');
        if (!url || !key || key === 'complaints' || canonicalPath(url.pathname) === '/complaints' || reservedKeys.has(key)) continue;
        const href = url.pathname + url.search + url.hash;
        const route = itemPath(href);
        if (seen.has(route)) continue;
        seen.add(route);
        reservedKeys.add(key);
        const order = nav.order == null ? 1000 : Number(nav.order);
        managed.push([href, String(nav.label || page.title || 'صفحة'), key, Number.isFinite(order) ? order : 1000]);
      }
      return managed;
    } catch {
      return [];
    }
  }

  let items = baseItems;
  function activeKey() {
    if (currentPath === '/' && location.hash === '#programs') return 'programs';
    if (currentPath === '/' && location.hash === '#homepageGallery') return 'gallery';
    if (/^\/(articles\/|article-reader-|submit-article)/.test(currentPath)) return 'articles';
    if (currentPath.startsWith('/activities/')) return 'activities';
    return relatedPages.get(currentPath) ||
      [...items, joinItem, memberItem].find(([href]) => itemPath(href) === currentPath)?.[2] || '';
  }

  function setActive(key) {
    document.querySelectorAll('.medlife-global-header a[data-key]').forEach(link => {
      const active = link.dataset.key === key;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', itemPath(link.href) === currentPath ? 'page' : 'location');
      else link.removeAttribute('aria-current');
    });
  }

  function navLink([href, label, key]) {
    const link = document.createElement('a');
    link.href = href;
    link.textContent = label;
    link.dataset.key = key;
    return link;
  }

  const removeLegacyHeaders = () => {
    const canonicalPaths = baseItems.slice(1).map(([href]) => href);
    // Remove known legacy navigation containers.
    document.querySelectorAll(
      'body > header.top, body > header.nav, body > header.topbar,' +
      'body > header.gallery-legacy-header, body > header.support-legacy-header,' +
      'body > .site-header, body > .topbar, body > .navin, body > .mc11-nav'
    ).forEach(el => el.remove());

    // Some legacy pages use different wrapper/class names. Identify those
    // headers by their actual navigation links instead of relying on class names.
    document.querySelectorAll('body header, body > nav').forEach(element => {
      if (element.closest('.medlife-global-header')) return;
      const links = [...element.querySelectorAll('a[href]')].map(a => itemPath(a.getAttribute('href')));
      const matched = new Set(links.filter(href => canonicalPaths.includes(href)));
      if (matched.size >= 4) {
        const container = element.closest('header') || element;
        if (container && container !== document.body) container.remove();
      }
    });

    // Remove remaining top-level navigation-only wrappers that contain several
    // canonical links but are not semantic <header>/<nav> elements.
    document.querySelectorAll('body > *').forEach(element => {
      if (element.closest('.medlife-global-header')) return;
      const cls = String(element.className || '');
      if (!/(site-header|topbar|navin|navigation|header-in)/i.test(cls)) return;
      const links = [...element.querySelectorAll('a[href]')].map(a => itemPath(a.getAttribute('href')));
      const matched = new Set(links.filter(href => canonicalPaths.includes(href)));
      if (matched.size >= 4) element.remove();
    });
  };

  function build() {
    removeLegacyHeaders();
    const header = document.createElement('header');
    header.className = 'medlife-global-header';
    header.innerHTML = `
      <div class="medlife-global-wrap">
        <a class="medlife-global-brand" href="/" aria-label="مؤسسة ميدلايف — الرئيسية">
          <picture><source srcset="/images/medlife-logo.webp" type="image/webp"><img src="/logo.PNG" width="500" height="474" alt="مؤسسة ميدلايف"></picture>
        </a>
        <nav class="medlife-global-nav" aria-label="التنقل الرئيسي"></nav>
        <div class="medlife-global-actions" aria-label="إجراءات العضوية"></div>
        <button class="medlife-global-menu" type="button" aria-label="فتح قائمة التنقل" aria-expanded="false" aria-controls="medlife-global-mobile">القائمة</button>
      </div>
      <nav id="medlife-global-mobile" class="medlife-global-mobile" aria-label="قائمة التنقل" hidden></nav>
    `;

    const desktop = header.querySelector('.medlife-global-nav');
    const actions = header.querySelector('.medlife-global-actions');
    const menu = header.querySelector('.medlife-global-menu');
    const mobile = header.querySelector('.medlife-global-mobile');
    const desktopMember = navLink(memberItem);
    const desktopJoin = navLink(joinItem);
    desktopMember.classList.add('member');
    desktopJoin.classList.add('join');
    actions.append(desktopMember, desktopJoin);

    const mobileMember = navLink(memberItem);
    const mobileJoin = navLink(joinItem);
    mobileJoin.classList.add('mobile-join');
    desktop.append(...baseItems.map(navLink));
    mobile.append(...baseItems.map(navLink), mobileMember, mobileJoin);
    document.body.prepend(header);
    setActive(activeKey());

    if (currentPath === '/forum-v3') {
      const sub = document.createElement('nav');
      sub.className = 'medlife-forum-subnav';
      sub.setAttribute('aria-label', 'تنقل المنتدى');
      sub.innerHTML = `
        <div class="medlife-forum-subnav-inner">
          <a href="#about" data-forum-key="about">عن المنتدى</a>
          <a href="#activities" data-forum-key="activities">الأنشطة</a>
          <a href="#booking" data-forum-key="booking">احجز مساحتك</a>
          <a href="#contact" data-forum-key="contact">تواصل معنا</a>
        </div>`;
      header.insertAdjacentElement('afterend', sub);

      const style = document.createElement('style');
      style.id = 'medlife-forum-subnav-style';
      style.textContent = `
        .medlife-forum-subnav{position:sticky;top:72px;z-index:2400;background:rgba(255,255,255,.97);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-bottom:1px solid #e8edf3;box-shadow:0 5px 15px rgba(21,29,54,.045);animation:medlifeForumSubnavIn .28s ease-out both}
        .medlife-forum-subnav-inner{width:min(1180px,calc(100% - 28px));min-height:48px;margin:auto;display:flex;align-items:stretch;justify-content:center;gap:3px;overflow-x:auto;scrollbar-width:none}
        .medlife-forum-subnav-inner::-webkit-scrollbar{display:none}
        .medlife-forum-subnav-inner a{position:relative;display:flex;align-items:center;justify-content:center;padding:0 16px;color:#151d36;text-decoration:none;font:800 12px Cairo,sans-serif;white-space:nowrap;transition:color .2s ease,background .2s ease}
        .medlife-forum-subnav-inner a::after{content:"";position:absolute;left:14px;right:14px;bottom:6px;height:2px;border-radius:999px;background:#ff2a54;transform:scaleX(0);transition:transform .2s ease}
        .medlife-forum-subnav-inner a:hover{color:#ff2a54;background:#fff8fa;border-radius:8px}
        .medlife-forum-subnav-inner a.active{color:#ff2a54}
        .medlife-forum-subnav-inner a.active::after{transform:scaleX(1)}
        @keyframes medlifeForumSubnavIn{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}
        @media(max-width:1050px){.medlife-forum-subnav{top:64px}}
        @media(max-width:700px){.medlife-forum-subnav-inner{justify-content:flex-start}.medlife-forum-subnav-inner a{padding:0 13px;font-size:11px}}
      `;
      document.head.appendChild(style);

      const forumLinks = [...sub.querySelectorAll('[data-forum-key]')];
      const setForumActive = key => forumLinks.forEach(a => a.classList.toggle('active', a.dataset.forumKey === key));
      const sections = forumLinks.map(a => [a.getAttribute('href').slice(1), a.dataset.forumKey]);
      if ('IntersectionObserver' in window) {
        const observer = new IntersectionObserver(entries => {
          const visible = entries.filter(entry => entry.isIntersecting).sort((a,b) => b.intersectionRatio - a.intersectionRatio)[0];
          if (visible) setForumActive(visible.target.dataset.forumKey);
        }, {rootMargin:'-26% 0px -58% 0px', threshold:[0,.2,.5,.8]});
        sections.forEach(([id,key]) => {
          const el = document.getElementById(id);
          if (el) { el.dataset.forumKey = key; observer.observe(el); }
        });
      }
      forumLinks.forEach(a => a.addEventListener('click', () => setForumActive(a.dataset.forumKey)));
    }

    if (currentPath === '/support') {
      const sub = document.createElement('nav');
      sub.className = 'medlife-support-subnav';
      sub.setAttribute('aria-label', 'تنقل صندوق الدعم');
      sub.innerHTML = `
        <div class="medlife-support-subnav-inner">
          <a href="/support-request" data-support-key="request">تقديم طلب مساعدة</a>
          <a href="#cases" data-support-key="cases">حالات الدعم المتاحة</a>
        </div>`;
      header.insertAdjacentElement('afterend', sub);

      const style = document.createElement('style');
      style.id = 'medlife-support-subnav-style';
      style.textContent = `
        .medlife-support-subnav{position:sticky;top:72px;z-index:2400;background:rgba(255,255,255,.97);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-bottom:1px solid #e8edf3;box-shadow:0 5px 15px rgba(21,29,54,.045);animation:medlifeSupportSubnavIn .28s ease-out both}
        .medlife-support-subnav-inner{width:min(1180px,calc(100% - 28px));min-height:48px;margin:auto;display:flex;align-items:stretch;justify-content:center;gap:3px;overflow-x:auto;scrollbar-width:none}
        .medlife-support-subnav-inner::-webkit-scrollbar{display:none}
        .medlife-support-subnav-inner a{position:relative;display:flex;align-items:center;justify-content:center;padding:0 17px;color:#151d36;text-decoration:none;font:800 12px Cairo,sans-serif;white-space:nowrap;transition:color .2s ease,background .2s ease}
        .medlife-support-subnav-inner a::after{content:"";position:absolute;left:14px;right:14px;bottom:6px;height:2px;border-radius:999px;background:#e83255;transform:scaleX(0);transition:transform .2s ease}
        .medlife-support-subnav-inner a:hover{color:#e83255;background:#fff8fa;border-radius:8px}
        .medlife-support-subnav-inner a.active{color:#e83255}
        .medlife-support-subnav-inner a.active::after{transform:scaleX(1)}
        @keyframes medlifeSupportSubnavIn{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}
        @media(max-width:1050px){.medlife-support-subnav{top:64px}}
        @media(max-width:700px){.medlife-support-subnav-inner{justify-content:flex-start}.medlife-support-subnav-inner a{padding:0 13px;font-size:11px}}
      `;
      document.head.appendChild(style);

      const supportLinks = [...sub.querySelectorAll('[data-support-key]')];
      const setSupportActive = key => supportLinks.forEach(a => a.classList.toggle('active', a.dataset.supportKey === key));
      const sections = supportLinks.filter(a => a.hash).map(a => [a.getAttribute('href').slice(1), a.dataset.supportKey]);
      if ('IntersectionObserver' in window) {
        const observer = new IntersectionObserver(entries => {
          const visible = entries.filter(entry => entry.isIntersecting).sort((a,b) => b.intersectionRatio - a.intersectionRatio)[0];
          if (visible) setSupportActive(visible.target.dataset.supportKey);
        }, {rootMargin:'-26% 0px -58% 0px', threshold:[0,.2,.5,.8]});
        sections.forEach(([id,key]) => {
          const el = document.getElementById(id);
          if (el) { el.dataset.supportKey = key; observer.observe(el); }
        });
      }
      setSupportActive(location.hash === '#cases' ? 'cases' : '');
      supportLinks.forEach(a => a.addEventListener('click', () => setSupportActive(a.dataset.supportKey)));
    }

    if (!document.getElementById('medlife-global-nav-style')) {
      const style = document.createElement('style');
      style.id = 'medlife-global-nav-style';
      style.textContent = `
        .medlife-global-header{position:sticky;top:0;z-index:2500;background:rgba(255,255,255,.97);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);border-bottom:1px solid #e5eaf1;box-shadow:0 8px 24px rgba(21,29,54,.07)}
        .medlife-global-wrap{width:min(1320px,calc(100% - 28px));min-height:72px;margin:auto;display:flex;align-items:center;gap:16px}
        .medlife-global-brand{flex:0 0 auto;display:flex;align-items:center;text-decoration:none;margin-inline-end:2px}.medlife-global-brand picture{display:contents}.medlife-global-brand img{height:48px;width:auto;display:block;object-fit:contain}
        .medlife-global-nav{overflow:hidden;flex:1 1 auto;display:flex;align-items:stretch;justify-content:center;gap:2px;min-width:0;min-height:72px}
        .medlife-global-nav a{flex:none;position:relative;display:flex;align-items:center;padding:0 10px;color:#151d36;text-decoration:none;font:800 12px Cairo,sans-serif;white-space:nowrap;transition:color .2s ease,background .2s ease}
        .medlife-global-nav a::after{content:"";position:absolute;left:10px;right:10px;bottom:9px;height:2px;border-radius:999px;background:#ff2a54;transform:scaleX(0);transition:transform .22s ease}
        .medlife-global-nav a:hover{color:#ff2a54;background:#fff8fa;border-radius:8px}.medlife-global-nav a.active{color:#ff2a54}.medlife-global-nav a.active::after{transform:scaleX(1)}
        .medlife-global-actions{display:flex;flex:0 0 auto;align-items:center;gap:7px}.medlife-global-actions a{display:inline-flex;align-items:center;justify-content:center;border:1px solid #dde4ed;border-radius:10px;padding:8px 11px;color:#151d36;background:#fff;text-decoration:none;font:800 11px Cairo,sans-serif;white-space:nowrap;transition:.2s ease}.medlife-global-actions a:hover{border-color:#ff2a54;color:#ff2a54;transform:translateY(-1px)}.medlife-global-actions .join{background:#ff2a54;border-color:#ff2a54;color:#fff}.medlife-global-actions .join:hover{background:#ea234a;border-color:#ea234a;color:#fff}
        .medlife-global-menu{display:none;border:1px solid #dde4ed;background:#f7f9fc;color:#151d36;border-radius:10px;padding:9px 13px;font:800 12px Cairo,sans-serif;cursor:pointer}
        .medlife-global-mobile{max-height:calc(100dvh - 64px);overflow:auto;border-top:1px solid #e8edf3;background:#fff;box-shadow:0 10px 20px rgba(21,29,54,.06)}.medlife-global-mobile a{display:block;padding:12px 18px;border-bottom:1px solid #eef2f7;color:#151d36;text-decoration:none;font:800 13px Cairo,sans-serif}.medlife-global-mobile a.active{color:#ff2a54;background:#fff7f9;border-inline-start:3px solid #ff2a54}.medlife-global-mobile .mobile-join{color:#fff;background:#ff2a54;border-inline-start:0;justify-content:center;margin:10px 14px;border-radius:12px;border-bottom:0}
        .medlife-global-header a:focus-visible,.medlife-global-header button:focus-visible{outline:2px solid #b91b3e;outline-offset:-2px}
        .medlife-global-mobile[hidden]{display:none!important}
        .medlife-global-actions a.active{border-color:#e83255}
        .medlife-global-header.is-compact .medlife-global-nav,.medlife-global-header.is-compact .medlife-global-actions{display:none}
        .medlife-global-header.is-compact .medlife-global-menu{display:block;margin-inline-start:auto}
        @media(max-width:1240px){.medlife-global-nav a{padding-inline:7px;font-size:11px}.medlife-global-actions a{padding:9px 10px}.medlife-global-nav{gap:0}}
        @media(max-width:1050px){.medlife-global-nav,.medlife-global-actions{display:none}.medlife-global-menu{display:block;margin-inline-start:auto}.medlife-global-wrap{min-height:64px}.medlife-global-brand img{height:44px}}
        @media(max-width:430px){.medlife-global-wrap{width:calc(100% - 18px)}.medlife-global-brand img{height:40px}.medlife-global-menu{padding:8px 10px}}
      `;
      document.head.appendChild(style);
    }

    function setMenuOpen(open) {
      mobile.hidden = !open;
      menu.setAttribute('aria-expanded', String(open));
      menu.setAttribute('aria-label', open ? 'إغلاق قائمة التنقل' : 'فتح قائمة التنقل');
    }
    menu.addEventListener('click', () => setMenuOpen(mobile.hidden));
    mobile.addEventListener('click', event => {
      if (event.target.closest('a')) setMenuOpen(false);
    });
    header.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !mobile.hidden) {
        setMenuOpen(false);
        menu.focus();
      }
    });

    function fitNavigation() {
      header.classList.remove('is-compact');
      header.classList.toggle('is-compact', desktop.clientWidth > 0 && desktop.scrollWidth > desktop.clientWidth + 1);
      if (menu.getClientRects().length === 0) setMenuOpen(false);
    }
    window.addEventListener('resize', fitNavigation);
    document.fonts?.ready.then(fitNavigation);
    fitNavigation();

    void loadManagedItems().then(managed => {
      if (!managed.length) return;
      items = [...baseItems, ...managed].sort((a,b) => a[3] - b[3]);
      // Add managed links without replacing the focused item in either menu.
      const allBaseItems = new Set(baseItems);
      for (const list of [desktop, mobile]) {
        for (const item of items) {
          if (allBaseItems.has(item)) continue;
          const next = items.slice(items.indexOf(item) + 1).find(entry => allBaseItems.has(entry));
          const before = next ? [...list.children].find(link => link.dataset.key === next[2]) : (list === mobile ? mobileMember : null);
          list.insertBefore(navLink(item), before || null);
        }
      }
      setActive(activeKey());
      fitNavigation();
    });
  }

  window.addEventListener('hashchange', () => setActive(activeKey()));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build, {once:true});
  else build();
})();
