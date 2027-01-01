/* Rowdy Social website — TypeScript source (original code).
   `npm run build:website` compiles website/ts/*.ts to website/js/*.js;
   the pages load the compiled JS. Device-local data (localStorage),
   with an optional backend API connection (Languages page).
   Sample posts are labelled SAMPLE. They are not real users. */
(function () {
    'use strict';
    var C = window.RowdyCore;
    var KEY = 'rowdySocial.v1';
    function svgArt(title, sub, c1, c2) {
        var svg = "<svg xmlns='http://www.w3.org/2000/svg' width='900' height='900'>" +
            "<defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'>" +
            "<stop offset='0' stop-color='" + c1 + "'/><stop offset='1' stop-color='" + c2 + "'/></linearGradient></defs>" +
            "<rect width='900' height='900' fill='url(#g)'/>" +
            "<circle cx='720' cy='180' r='90' fill='rgba(255,255,255,.85)'/>" +
            "<path d='M0 700 L260 420 L430 620 L620 380 L900 680 L900 900 L0 900 Z' fill='rgba(0,0,0,.35)'/>" +
            "<text x='60' y='150' font-family='Arial' font-size='72' font-weight='bold' fill='white'>" + title + "</text>" +
            "<text x='60' y='215' font-family='Arial' font-size='36' fill='rgba(255,255,255,.9)'>" + sub + "</text>" +
            "<text x='60' y='840' font-family='Arial' font-size='30' fill='rgba(255,255,255,.85)'>SAMPLE PHOTO</text></svg>";
        return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }
    function sampleData(mode) {
        var now = Date.now();
        if (mode === 'kids')
            return {
                profile: { name: 'My Kid Profile', handle: '@mykid', bio: 'Kids Safe mode. Private by default.', color: '#22c55e', isPrivate: true },
                following: [], saved: [], posts: [
                    { id: 'sample_k1', mode: 'kids', author: 'Rowdy Team (sample)', text: 'Welcome to Kids Safe! Post a drawing, a pet photo, or a kind word. #kindness #kidsafe', photo: svgArt('Kids Safe', 'Kind posts only', '#16a34a', '#0ea5e9'), tags: ['#kindness', '#kidsafe'], likes: [], comments: [], createdAt: now - 3600e3, sample: true },
                    { id: 'sample_k2', mode: 'kids', author: 'Rowdy Team (sample)', text: 'Story time: tap a story circle at the top, then make your own story. #stories', photo: svgArt('Story Time', 'Tap the circles', '#f59e0b', '#ec4899'), tags: ['#stories'], likes: [], comments: [], createdAt: now - 7200e3, sample: true }
                ],
                stories: [{ id: 'sample_ks1', author: 'Rowdy Team (sample)', text: 'Be kind today!', color: '#16a34a', createdAt: now - 1800e3, sample: true }],
                reels: [{ id: 'sample_kr1', author: 'Rowdy Team (sample)', caption: 'Sample reel: mountain sunrise (add your own video in Create)', color1: '#16a34a', color2: '#0ea5e9', likes: [], comments: [], sample: true, createdAt: now - 5400e3 }],
                threads: []
            };
        return {
            profile: { name: 'My Profile', handle: '@me', bio: 'Rowdy Social — photos + short posts.', color: '#f97316', isPrivate: false },
            following: [], saved: [], posts: [
                { id: 'sample_a1', mode: 'adult', author: 'Rowdy Team (sample)', text: 'Welcome to Rowdy Social: photo posts like Instagram, short text posts like X, one feed. #rowdy #trucks', photo: svgArt('Rowdy Social', 'Welcome', '#f97316', '#dc2626'), tags: ['#rowdy', '#trucks'], likes: [], comments: [], createdAt: now - 3600e3, sample: true },
                { id: 'sample_a2', mode: 'adult', author: 'Rowdy Team (sample)', text: 'Text-only posts work too. 500 characters, hashtags, likes and comments. What are you building today? #buildinpublic', photo: null, tags: ['#buildinpublic'], likes: [], comments: [], createdAt: now - 7200e3, sample: true },
                { id: 'sample_a3', mode: 'adult', author: 'Rowdy Team (sample)', text: 'Reels are vertical video. Open Reels, or add your own video file in Create. #reels', photo: svgArt('Reels', 'Vertical video', '#7c3aed', '#db2777'), tags: ['#reels'], likes: [], comments: [], createdAt: now - 10800e3, sample: true }
            ],
            stories: [
                { id: 'sample_as1', author: 'Rowdy Team (sample)', text: 'New here? Tap Create!', color: '#f97316', createdAt: now - 1800e3, sample: true },
                { id: 'sample_as2', author: 'Rowdy Team (sample)', text: 'Kids Safe is separate + parent controlled.', color: '#16a34a', createdAt: now - 2700e3, sample: true }
            ],
            reels: [
                { id: 'sample_ar1', author: 'Rowdy Team (sample)', caption: 'Sample reel: sunset drive. Add your own video in Create. #reels', color1: '#f97316', color2: '#7c3aed', likes: [], comments: [], sample: true, createdAt: now - 5400e3 },
                { id: 'sample_ar2', author: 'Rowdy Team (sample)', caption: 'Sample reel: city lights. Like and comment work on reels too.', color1: '#0ea5e9', color2: '#111827', likes: [], comments: [], sample: true, createdAt: now - 9000e3 }
            ],
            threads: []
        };
    }
    function load() {
        try {
            var raw = localStorage.getItem(KEY);
            if (raw)
                return JSON.parse(raw);
        }
        catch (e) { /* fresh start below */ }
        return { mode: 'adult', adult: sampleData('adult'), kids: sampleData('kids'),
            parental: { pinHash: null, approvedContacts: [], commentsOn: true, screenMinutes: 0 },
            kidsStartedAt: null };
    }
    var db = load();
    ['adult', 'kids'].forEach(function (m) { if (!db[m].saved)
        db[m].saved = []; if (!db[m].following)
        db[m].following = []; });
    var feedTab = 'foryou', profileTab = 'posts';
    var openPostId = null;
    var liveStatusText = '○ Device-only — connect a backend for real-time';
    var liveIsOn = false;
    // Deep link into Kids Safe only (leaving still needs the parent PIN).
    if (/[?&]mode=kids/.test(location.search) && db.mode !== 'kids') {
        db.mode = 'kids';
        db.kidsStartedAt = Date.now();
    }
    function save() { try {
        localStorage.setItem(KEY, JSON.stringify(db));
    }
    catch (e) {
        toast('Storage full — photo too big?');
    } }
    function me() { return db[db.mode]; }
    function ctx() {
        return { mode: db.mode, approvedContacts: db.parental.approvedContacts,
            commentsOn: db.parental.commentsOn };
    }
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
        });
    }
    function ago(ts) {
        var m = Math.max(1, Math.round((Date.now() - ts) / 60000));
        if (m < 60)
            return m + 'm';
        if (m < 1440)
            return Math.round(m / 60) + 'h';
        return Math.round(m / 1440) + 'd';
    }
    function toast(msg) {
        var t = document.getElementById('toast');
        if (!t) {
            t = document.createElement('div');
            t.id = 'toast';
            document.body.appendChild(t);
        }
        t.textContent = msg;
        t.className = 'show';
        setTimeout(function () { t.className = ''; }, 3400);
    }
    function avatar(name, color, size) {
        var initial = esc(String(name || '?').trim().charAt(0).toUpperCase() || '?');
        return '<span class="avatar" style="background:' + esc(color || '#f97316') +
            ';width:' + (size || 42) + 'px;height:' + (size || 42) + 'px;font-size:' +
            Math.round((size || 42) * 0.45) + 'px">' + initial + '</span>';
    }
    /* ---------- chrome: sidebar / topbar / bottom nav / mode switch ---------- */
    var PAGES = [
        ['index.html', 'Home', '⌂'], ['explore.html', 'Explore', '◎'],
        ['search.html', 'Search', '⌕'],
        ['reels.html', 'Reels', '▶'], ['create.html', 'Create', '＋'],
        ['messages.html', 'Messages', '➤'], ['activity.html', 'Activity', '♡'], ['profile.html', 'Profile', '◉'],
        ['login.html', 'Login', '🔐'], ['signup.html', 'Sign up', '✎'],
        ['safety.html', 'Kids + Parents', '🛡'], ['about.html', 'About', 'ℹ'],
        ['contact.html', 'Contact', '✆'],
        ['languages.html', 'Languages', '⌘']
    ];
    function chrome() {
        var here = location.pathname.split('/').pop() || 'index.html';
        /* Rowdy Social logo is Home — no duplicate Home link in the sidebar.
           The mobile bottom bar keeps just the ⌂ home icon (PAGES[0]). */
        var nav = PAGES.slice(1).map(function (p) {
            return '<a class="navlink' + (p[0] === here ? ' active' : '') + '" href="' + p[0] + '">' +
                '<span class="navicon">' + p[2] + '</span>' + p[1] + '</a>';
        }).join('');
        var side = document.getElementById('sidebar');
        var notifCount = me().posts.reduce(function (n, x) { return n + x.likes.length + x.comments.length; }, 0);
        var badges = { 'messages.html': me().threads.length, 'reels.html': me().reels.length };
        nav = PAGES.slice(1).map(function (p) {
            return '<a class="navlink' + (p[0] === here ? ' active' : '') + '" href="' + p[0] + '">' +
                '<span class="navicon">' + p[2] + '</span><span class="navlabel">' + p[1] + '</span>' +
                (badges[p[0]] ? '<span class="navbadge">' + badges[p[0]] + '</span>' : '') + '</a>';
        }).join('');
        if (side)
            side.innerHTML =
                '<a class="logo" href="index.html" aria-label="Rowdy Social — home" title="Rowdy Social — home"><span class="logobadge"><img src="assets/logo.png?v=ultra-8c0bb948" alt="" width="42" height="42"></span> Rowdy Social</a>' +
                    '<div class="modebox" role="group" aria-label="Mode">' +
                    '<button id="modeAdult" class="modebtn' + (db.mode === 'adult' ? ' on' : '') + '">Adult</button>' +
                    '<button id="modeKids" class="modebtn kids' + (db.mode === 'kids' ? ' on' : '') + '">Kids Safe</button></div>' +
                    '<div id="liveStatus" class="livebox' + (liveIsOn ? ' on' : '') + '">' + esc(liveStatusText) + '</div>' +
                    '<div class="sideactions"><a class="sideicon" href="search.html" aria-label="Search">⌕<span>Search</span></a>' +
                    '<button class="sideicon" id="notifBtn" aria-label="Notifications">♡<span>Activity</span>' +
                    (notifCount ? '<b class="navbadge">' + notifCount + '</b>' : '') + '</button>' +
                    '<a class="sideicon" href="messages.html" aria-label="Messages">✉<span>Messages</span></a></div>' +
                    '<nav>' + nav + '</nav>' +
                    '<a class="createcta" href="create.html">＋ Create post</a>' +
                    '<a class="accountrow" href="login.html">' + (session
                    ? '👤 ' + esc(session.user.name) + ' · ' + esc(session.user.email || session.user.handle)
                    : '🔐 Login — email, Google, GitHub') + '</a>' +
                    '<div id="notifPanel" class="notifpanel" hidden><strong>Activity</strong>' +
                    (notifCount ? me().posts.filter(function (x) { return x.likes.length || x.comments.length; }).map(function (x) {
                        return '<p>♥ ' + x.likes.length + ' · 💬 ' + x.comments.length + ' on “' + esc(x.text.slice(0, 42)) + '”</p>';
                    }).join('')
                        : '<p class="hint">Likes and comments on your posts show here.</p>') + '</div>' +
                    '<a class="sideprofile" href="profile.html">' + avatar(me().profile.name, me().profile.color, 40) +
                    '<div><strong>' + esc(me().profile.name) + '</strong><br><small>' + esc(me().profile.handle) +
                    (me().profile.isPrivate ? ' · Private' : '') + '</small></div><span class="sidechev">›</span></a>' +
                    '<p class="sidefoot">About · Kids + Parents · Contact<br>© Rowdy Social by Jayden Imel</p>';
        var nb = document.getElementById('notifBtn');
        if (nb)
            nb.onclick = function () { var pn = document.getElementById('notifPanel'); pn.hidden = !pn.hidden; };
        var layout = document.querySelector('.layout');
        if (layout) {
            var oldRail = document.getElementById('rightrail');
            if (oldRail)
                oldRail.remove();
            var rail = document.createElement('aside');
            rail.id = 'rightrail';
            var tagCounts = {};
            me().posts.forEach(function (x) { (x.tags || []).forEach(function (t) { tagCounts[t] = (tagCounts[t] || 0) + 1; }); });
            var trending = Object.keys(tagCounts).sort(function (a, b) { return tagCounts[b] - tagCounts[a]; }).slice(0, 5);
            rail.innerHTML = '<div class="railprofile">' + avatar(me().profile.name, me().profile.color, 48) +
                '<div><strong>' + esc(me().profile.handle.replace('@', '')) + '</strong><br><small>' + esc(me().profile.name) + '</small></div>' +
                '<a href="profile.html">Profile</a></div>' +
                '<div class="railstats"><span><strong>' + me().posts.filter(function (x) { return !x.sample; }).length + '</strong> posts</span>' +
                '<span><strong>' + me().following.length + '</strong> following</span><span><strong>' + me().saved.length + '</strong> saved</span></div>' +
                '<div class="railhead"><span>Suggested for you</span><a href="explore.html">See all</a></div>' +
                '<div class="railrow">' + avatar('Rowdy Team', '#64748b', 44) +
                '<div><strong>rowdyteam</strong><br><small>Sample · not a real user</small></div><a href="explore.html">Explore</a></div>' +
                '<div class="railrow">' + avatar('Kids Safe', '#16a34a', 44) +
                '<div><strong>kidssafe</strong><br><small>Parent controls + safety</small></div><a href="safety.html">Open</a></div>' +
                '<div class="railhead"><span>Trending</span><a href="explore.html">Explore</a></div>' +
                (trending.length ? trending.map(function (t, i) { return '<a class="trendrow" href="search.html?q=' + encodeURIComponent(t) + '"><span>' + (i + 1) + '</span><div><strong>' + esc(t) + '</strong><small>' + tagCounts[t] + ' post' + (tagCounts[t] > 1 ? 's' : '') + ' on this device</small></div></a>'; }).join('') : '<p class="hint">Add #hashtags to trend here.</p>') +
                '<p class="railnote">' + (db.mode === 'kids'
                ? 'Kids Safe: private, parent-approved contacts only, no stranger messages.'
                : 'Share photos, stories and short posts.') +
                '<br><br>About · Kids + Parents · Contact<br>© Rowdy Social by Jayden Imel</p>';
            layout.appendChild(rail);
        }
        var bottom = document.getElementById('bottomnav');
        /* Photo bottom bar: home, search, create, heart (activity), profile. */
        var bottomPages = [['index.html', 'Home', '⌂'], ['search.html', 'Search', '⌕'],
            ['create.html', 'Create', '⊞'], ['activity.html', 'Activity', '♡'], ['profile.html', 'Profile', '◉']];
        if (bottom)
            bottom.innerHTML = bottomPages.map(function (p) {
                return '<a class="' + (p[0] === here ? 'active' : '') + '" href="' + p[0] +
                    '" aria-label="' + p[1] + '"><span>' + p[2] + '</span></a>';
            }).join('');
        var ma = document.getElementById('modeAdult'), mk = document.getElementById('modeKids');
        if (mk)
            mk.onclick = function () { setMode('kids'); };
        if (ma)
            ma.onclick = function () { setMode('adult'); };
        screenTimeCheck();
    }
    function setMode(next) {
        if (next === db.mode)
            return;
        if (db.mode === 'kids' && next === 'adult' && db.parental.pinHash) {
            var pin = prompt('Parent PIN to leave Kids Safe:');
            if (!C.checkPin(pin || '', db.parental.pinHash)) {
                toast('Wrong PIN. Still in Kids Safe.');
                return;
            }
        }
        db.mode = next;
        if (next === 'kids')
            db.kidsStartedAt = Date.now();
        save();
        location.reload();
    }
    function screenTimeCheck() {
        if (db.mode !== 'kids' || !db.parental.screenMinutes || !db.kidsStartedAt)
            return;
        var left = C.screenTimeLeft(db.kidsStartedAt, db.parental.screenMinutes);
        var bar = document.getElementById('screentime');
        if (bar)
            bar.textContent = left.over
                ? 'Screen time is up. Ask a parent to add more time in Kids + Parents.'
                : 'Kids Safe screen time left: about ' + left.leftMinutes + ' min';
        if (bar)
            bar.style.display = 'block';
    }
    /* ---------- posts ---------- */
    function postCard(p) {
        var liked = p.likes.indexOf(me().profile.handle) !== -1;
        var following = me().following.indexOf(p.author) !== -1;
        var comments = p.comments.map(function (c) {
            return '<div class="comment"><strong>' + esc(c.author) + '</strong> ' + esc(c.text) + '</div>';
        }).join('');
        return '<article class="post" data-id="' + p.id + '">' +
            '<header>' + avatar(p.author, p.sample ? '#64748b' : me().profile.color) +
            '<div class="who"><strong>' + esc(p.author) + '</strong>' +
            (p.sample ? ' <span class="samplebadge">SAMPLE</span>' : '') +
            '<br><small>' + ago(p.createdAt) + ' ago · ' + (p.mode === 'kids' ? 'Kids Safe' : 'Adult') + '</small></div>' +
            (p.author !== me().profile.name
                ? '<button class="btn small ghost followbtn" data-author="' + esc(p.author) + '">' +
                    (following ? 'Following' : 'Follow') + '</button>' : '') +
            '</header>' +
            (p.photo ? '<div class="photowrap" title="Double-tap to like"><img class="postphoto" alt="Post photo" src="' + p.photo + '"><span class="heartburst">♥</span><span class="photodots"><i class="on"></i><i></i><i></i></span></div>' : '') +
            '<div class="postbody"><p class="likeline">' + (p.likes.length ? p.likes.length + ' like' + (p.likes.length > 1 ? 's' : '') : 'Be the first to like') + '</p><p class="posttext"><strong>' + esc(p.author.replace(' (sample)', '')) + '</strong> ' + esc(p.text).replace(/(#[\w]+)/g, function (tag) { return '<a class="hashtag" href="search.html?q=' + encodeURIComponent(tag) + '">' + tag + '</a>'; }) + '</p>' +
            '<div class="actions">' +
            '<button class="act likebtn' + (liked ? ' liked' : '') + '">♥ <span>' + p.likes.length + '</span></button>' +
            '<button class="act commentfocus">💬 <span>' + p.comments.length + '</span></button>' +
            '<button class="act repostbtn' + ((p.reposts || []).indexOf(me().profile.handle) !== -1 ? ' liked' : '') + '">🔁 <span>' + (p.reposts || []).length + '</span></button>' +
            '<button class="act sharebtn">↗</button><button class="act savebtn' + (me().saved.indexOf(p.id) !== -1 ? ' liked' : '') + '" aria-label="Save post">' + (me().saved.indexOf(p.id) !== -1 ? '🔖' : '♡ Save') + '</button>' +
            (p.sample ? '' : '<button class="act deletebtn">Delete</button>') +
            '</div><div class="comments">' + comments + '</div>' +
            '<form class="commentform"><input maxlength="' + C.MAX_COMMENT_CHARS +
            '" placeholder="Add a kind comment…" aria-label="Add a comment">' +
            '<button class="btn small">Post</button></form></div></article>';
    }
    function wirePosts(root) {
        root.querySelectorAll('.post').forEach(function (card) {
            var id = card.getAttribute('data-id');
            function find() { return me().posts.filter(function (p) { return p.id === id; })[0]; }
            var like = card.querySelector('.likebtn');
            if (like)
                like.onclick = function () {
                    var p = find();
                    C.toggleLike(p, me().profile.handle);
                    save();
                    syncAction('/api/posts/' + p.id + '/like', { handle: me().profile.handle });
                    render();
                };
            var repost = card.querySelector('.repostbtn');
            if (repost)
                repost.onclick = function () {
                    var rp = find();
                    C.toggleRepost(rp, me().profile.handle);
                    save();
                    syncAction('/api/posts/' + rp.id + '/repost', { handle: me().profile.handle });
                    render();
                    toast('Repost updated.');
                };
            var saveBtn = card.querySelector('.savebtn');
            if (saveBtn)
                saveBtn.onclick = function () {
                    var i = me().saved.indexOf(id);
                    if (i === -1) {
                        me().saved.push(id);
                        toast('Saved to your profile.');
                    }
                    else {
                        me().saved.splice(i, 1);
                        toast('Removed from saved.');
                    }
                    save();
                    render();
                };
            var wrap = card.querySelector('.photowrap');
            if (wrap)
                wrap.ondblclick = function () {
                    wrap.classList.remove('burst');
                    void wrap.offsetWidth;
                    wrap.classList.add('burst');
                    var p2 = find();
                    if (p2.likes.indexOf(me().profile.handle) === -1) {
                        C.toggleLike(p2, me().profile.handle);
                        save();
                        syncAction('/api/posts/' + p2.id + '/like', { handle: me().profile.handle });
                        setTimeout(render, 450);
                    }
                };
            var share = card.querySelector('.sharebtn');
            if (share)
                share.onclick = function () {
                    var p = find(), text = p.author + ': ' + p.text;
                    if (navigator.share)
                        navigator.share({ title: 'Rowdy Social', text: text }).catch(function () { });
                    else if (navigator.clipboard)
                        navigator.clipboard.writeText(text).then(function () { toast('Copied to share.'); });
                    else
                        toast(text);
                };
            var del = card.querySelector('.deletebtn');
            if (del)
                del.onclick = function () {
                    me().posts = me().posts.filter(function (p) { return p.id !== id; });
                    save();
                    render();
                    toast('Post deleted.');
                };
            var fol = card.querySelector('.followbtn');
            if (fol)
                fol.onclick = function () {
                    var author = fol.getAttribute('data-author');
                    var i = me().following.indexOf(author);
                    if (i !== -1) {
                        me().following.splice(i, 1);
                        save();
                        render();
                        return;
                    }
                    var check = C.canFollow(ctx(), author);
                    if (!check.ok) {
                        toast(check.reason);
                        return;
                    }
                    me().following.push(author);
                    save();
                    render();
                    toast('Following ' + author);
                };
            var form = card.querySelector('.commentform');
            if (form)
                form.onsubmit = function (e) {
                    e.preventDefault();
                    var gate = C.canComment(ctx());
                    if (!gate.ok) {
                        toast(gate.reason);
                        return;
                    }
                    var input = form.querySelector('input');
                    var cp = find();
                    var r = C.addComment(cp, db.mode, me().profile.name, input.value);
                    if (!r.ok) {
                        toast(r.reason);
                        return;
                    }
                    save();
                    syncAction('/api/posts/' + cp.id + '/comments', { author: me().profile.name, text: r.comment.text });
                    render();
                };
            var cf = card.querySelector('.commentfocus');
            if (cf)
                cf.onclick = function () { var i = card.querySelector('.commentform input'); if (i)
                    i.focus(); };
        });
    }
    /* ---------- stories ---------- */
    function storiesRow() {
        var items = me().stories.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
        return '<div class="stories">' +
            '<button class="story addstory" id="addStory"><span class="ring add">' + esc(me().profile.name.charAt(0)) + '<b class="addbadge">＋</b></span><small>Your story</small></button>' +
            items.map(function (s, i) {
                return '<button class="story" data-story="' + i + '"><span class="ring" style="background:' +
                    esc(s.color) + '">' + esc(s.author.charAt(0)) + '</span><small>' +
                    esc(s.author.replace(' (sample)', '')) + (s.sample ? ' · sample' : '') + '</small></button>';
            }).join('') + '</div>';
    }
    function wireStories(root) {
        var add = root.querySelector('#addStory');
        if (add)
            add.onclick = function () {
                var text = prompt('Your story text (max ' + C.MAX_STORY_CHARS + ' characters):');
                if (!text)
                    return;
                if (db.mode === 'kids' && C.containsBlocked(text).length) {
                    toast('Kids Safe blocked some words.');
                    return;
                }
                var story = { id: C.makeId('story'), author: me().profile.name,
                    text: C.cleanText(text, C.MAX_STORY_CHARS), color: me().profile.color,
                    createdAt: Date.now(), sample: false };
                me().stories.unshift(story);
                save();
                syncAction('/api/stories', { id: story.id, mode: db.mode, author: story.author, text: story.text });
                render();
                toast(apiUrl() ? 'Story posted live.' : 'Story posted for 24 hours (on this device).');
            };
        root.querySelectorAll('[data-story]').forEach(function (btn) {
            btn.onclick = function () { openStory(parseInt(btn.getAttribute('data-story'), 10)); };
        });
    }
    function openStory(index) {
        var items = me().stories.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
        var s = items[index];
        if (!s)
            return;
        var old = document.getElementById('storyviewer');
        if (old)
            old.remove();
        var v = document.createElement('div');
        v.id = 'storyviewer';
        v.innerHTML = '<div class="storycard" style="background:' + esc(s.color) + '">' +
            '<div class="storysegments">' + items.map(function (_, i) {
            return '<span class="seg' + (i < index ? ' done' : i === index ? ' now' : '') + '"><i></i></span>';
        }).join('') + '</div>' +
            '<header>' + avatar(s.author, 'rgba(0,0,0,.35)', 36) + '<strong>' + esc(s.author) + '</strong>' +
            (s.sample ? ' <span class="samplebadge">SAMPLE</span>' : '') +
            '<button id="storyClose" aria-label="Close story">✕</button></header>' +
            '<p>' + esc(s.text) + '</p><small>' + ago(s.createdAt) + ' ago</small></div>';
        document.body.appendChild(v);
        var timer = setTimeout(function () { v.remove(); if (index + 1 < items.length)
            openStory(index + 1); }, 4000);
        v.querySelector('#storyClose').onclick = function () { clearTimeout(timer); v.remove(); };
        v.querySelector('.storycard').onclick = function (e) {
            if (e.target.id === 'storyClose')
                return;
            clearTimeout(timer);
            var rect = v.querySelector('.storycard').getBoundingClientRect();
            var next = (e.clientX - rect.left) > rect.width * 0.35 ? index + 1 : index - 1;
            v.remove();
            if (next >= 0 && next < items.length)
                openStory(next);
        };
        v.onclick = function (e) { if (e.target === v) {
            clearTimeout(timer);
            v.remove();
        } };
    }
    /* ---------- pages ---------- */
    var page = document.body.getAttribute('data-page') || 'home';
    var main = document.getElementById('main');
    function composerHTML() {
        return '<section class="composer"><form id="composer"><div class="composerhead">' +
            avatar(me().profile.name, me().profile.color, 36) +
            '<textarea id="postText" maxlength="' + C.MAX_POST_CHARS +
            '" rows="1" placeholder="' + (db.mode === 'kids'
            ? 'Share something kind… (no links, no personal info)'
            : 'What is happening? Add #hashtags…') + '"></textarea></div>' +
            '<div class="composerrow"><label class="btn ghost small">📷 Photo<input type="file" id="postPhoto" accept="image/*" hidden></label>' +
            '<span id="photoName" class="hint"></span><span class="hint" id="charCount">0/' + C.MAX_POST_CHARS + '</span>' +
            '<button class="btn">Post</button></div><img id="photoPreview" class="preview" alt="" hidden></form></section>';
    }
    function wireComposer(root) {
        var form = root.querySelector('#composer');
        if (!form)
            return;
        var photoData = null;
        var text = form.querySelector('#postText'), count = form.querySelector('#charCount');
        text.oninput = function () { count.textContent = text.value.length + '/' + C.MAX_POST_CHARS; };
        form.querySelector('#postPhoto').onchange = function (e) {
            var f = e.target.files[0];
            if (!f)
                return;
            form.querySelector('#photoName').textContent = f.name;
            var reader = new FileReader();
            reader.onload = function () {
                photoData = reader.result;
                var img = form.querySelector('#photoPreview');
                img.src = photoData;
                img.hidden = false;
            };
            reader.readAsDataURL(f);
        };
        form.onsubmit = function (e) {
            e.preventDefault();
            var r = C.newPost(db.mode, me().profile.name, text.value, photoData);
            if (!r.ok) {
                toast(r.reason);
                return;
            }
            me().posts.unshift(r.post);
            save();
            syncPostToBackend(r.post);
            toast('Posted to ' + (db.mode === 'kids' ? 'Kids Safe' : 'Adult') + ' feed.');
            if (page === 'create')
                location.href = 'index.html';
            else
                render();
        };
    }
    function renderHome() {
        var q = (document.getElementById('feedSearch') || {}).value || '';
        var posts = C.feedForMode(me().posts, db.mode, q);
        if (feedTab === 'following')
            posts = posts.filter(function (p) { return me().following.indexOf(p.author) !== -1 || p.author === me().profile.name; });
        if (feedTab === 'saved')
            posts = posts.filter(function (p) { return me().saved.indexOf(p.id) !== -1; });
        main.innerHTML = '<div class="feedtop"><a class="feedtopicon" href="create.html" aria-label="Camera — create post">📷</a>' +
            '<a class="feedbrand" href="index.html">Rowdy Social</a>' +
            '<a class="feedtopicon" href="messages.html" aria-label="Messages">➤' +
            (me().threads.length ? '<b class="topbadge">' + me().threads.length + '</b>' : '') + '</a></div>' +
            '<div id="screentime" class="banner" style="display:none"></div>' +
            '<div class="feedtabs" role="tablist">' +
            [['foryou', 'For you'], ['following', 'Following'], ['saved', 'Saved']].map(function (t) {
                return '<button role="tab" data-feedtab="' + t[0] + '" class="' + (feedTab === t[0] ? 'on' : '') + '">' + t[1] + '</button>';
            }).join('') + '</div>' +
            storiesRow() + composerHTML() +
            '<input id="feedSearch" class="search" placeholder="Search posts, people, #hashtags…" value="' + esc(q) + '">' +
            (posts.length ? posts.map(postCard).join('')
                : '<section class="card empty">' + (feedTab === 'saved' ? 'No saved posts yet — tap Save on a post.' : feedTab === 'following' ? 'Follow someone and their posts show here.' : 'No posts match. Create the first one above.') + '</section>');
        main.querySelectorAll('[data-feedtab]').forEach(function (b) { b.onclick = function () { feedTab = b.getAttribute('data-feedtab'); renderHome(); }; });
        wireStories(main);
        wireComposer(main);
        wirePosts(main);
        var search = document.getElementById('feedSearch');
        search.oninput = function () {
            var v = search.value, pos = search.selectionStart;
            renderHome();
            var s2 = document.getElementById('feedSearch');
            s2.focus();
            s2.setSelectionRange(pos, pos);
        };
        screenTimeCheck();
    }
    function renderExplore() {
        var tags = {};
        me().posts.forEach(function (p) { (p.tags || []).forEach(function (t) { tags[t] = (tags[t] || 0) + 1; }); });
        var grid = me().posts.filter(function (p) { return p.photo; });
        main.innerHTML = '<h1>Explore</h1>' +
            (db.mode === 'kids' ? '<p class="sub">Kids Safe explore: only kid-safe sample + your posts. No outside links.</p>' : '') +
            '<div class="tagrow">' + (Object.keys(tags).length
            ? Object.keys(tags).sort().map(function (t) {
                return '<button class="tag" data-tag="' + esc(t) + '">' + esc(t) + ' · ' + tags[t] + '</button>';
            }).join('') : '<span class="hint">No hashtags yet — add #tags to a post.</span>') + '</div>' +
            '<div class="exploregrid">' + grid.map(function (p, i) {
            return '<button type="button" class="tile' + (i % 5 === 0 ? ' tall' : '') + '" data-open-post="' + esc(p.id) +
                '" aria-label="Open post by ' + esc(p.author) + '"><img alt="Explore photo" src="' + p.photo + '">' +
                '<span class="tilecaption"><span class="tileoverlay">♥ ' + p.likes.length + ' &nbsp; 💬 ' + p.comments.length + '</span>' +
                '<strong>' + esc(p.author) + '</strong>' + (p.sample ? ' · SAMPLE' : '') + '<br>' + esc(p.text.slice(0, 80)) + '</span></button>';
        }).join('') + '</div><div id="exploreFeed"></div>' +
            (function () {
                var open = me().posts.filter(function (p) { return p.id === openPostId; })[0];
                return open ? '<div class="postmodal" id="postModal" role="dialog" aria-modal="true" aria-label="Post">' +
                    '<button type="button" class="postmodalclose" id="postModalClose" aria-label="Close post">✕</button>' +
                    '<div class="postmodalcard">' + postCard(open) + '</div></div>' : '';
            })();
        main.querySelectorAll('[data-open-post]').forEach(function (b) {
            b.onclick = function () { openPostId = b.getAttribute('data-open-post'); render(); };
        });
        var modal = document.getElementById('postModal');
        if (modal) {
            wirePosts(modal);
            var closeBtn = document.getElementById('postModalClose');
            if (closeBtn)
                closeBtn.onclick = function () { openPostId = null; render(); };
            modal.onclick = function (e) { if (e.target === modal) {
                openPostId = null;
                render();
            } };
        }
        main.querySelectorAll('[data-tag]').forEach(function (b) {
            b.onclick = function () {
                var posts = C.feedForMode(me().posts, db.mode, b.getAttribute('data-tag'));
                var box = document.getElementById('exploreFeed');
                box.innerHTML = '<h2>' + esc(b.getAttribute('data-tag')) + '</h2>' + posts.map(postCard).join('');
                wirePosts(box);
                box.scrollIntoView({ behavior: 'smooth' });
            };
        });
    }
    /* ---------- search engine page ----------
       Search posts, videos, reels, people and hashtags (shared core
       searchAll, ranked). Filters + sort. When a backend is connected,
       /api/search results merge in too. Kids Safe searches Kids Safe only. */
    var searchType = 'all';
    var searchSort = 'top';
    var searchBackend = null;
    var searchBackendKey = '';
    function recentSearches() {
        try {
            return JSON.parse(localStorage.getItem('rowdyRecentSearches') || '[]');
        }
        catch (e) {
            return [];
        }
    }
    function rememberSearch(q) {
        if (!q.trim())
            return;
        var list = [q.trim()].concat(recentSearches().filter(function (x) {
            return x.toLowerCase() !== q.trim().toLowerCase();
        })).slice(0, 8);
        try {
            localStorage.setItem('rowdyRecentSearches', JSON.stringify(list));
        }
        catch (e) { /* ignore */ }
    }
    function renderSearch() {
        var params = new URLSearchParams(location.search);
        var q = params.get('q') || '';
        var input = document.getElementById('searchInput');
        if (input && document.activeElement === input)
            q = input.value;
        var local = C.searchAll({ mode: db.mode, posts: me().posts,
            reels: me().reels.map(function (r) {
                return { id: r.id, mode: db.mode, author: r.author,
                    caption: r.caption, likes: r.likes, comments: r.comments, createdAt: r.createdAt,
                    sample: r.sample, videoUrl: r.videoUrl || null };
            }),
            profile: me().profile, following: me().following }, q, { type: searchType, sort: searchSort, limit: 50 });
        // Merge backend results (same query/type/sort) when connected.
        var key = q + '|' + searchType + '|' + searchSort + '|' + db.mode;
        var base = apiUrl();
        if (base && searchBackendKey !== key) {
            searchBackendKey = key;
            fetch(base.replace(/\/$/, '') + '/api/search?mode=' + db.mode +
                '&q=' + encodeURIComponent(q) + '&type=' + searchType + '&sort=' + searchSort)
                .then(function (r) { return r.json(); })
                .then(function (j) { searchBackend = j; if (page === 'search')
                renderSearch(); })
                .catch(function () { searchBackend = null; });
        }
        var remote = (base && searchBackend && searchBackend.query === q) ? searchBackend : null;
        function mergeById(localList, remoteList) {
            var seen = {};
            return localList.concat(remoteList || []).filter(function (x) {
                if (!x || seen[x.id])
                    return false;
                seen[x.id] = true;
                return true;
            });
        }
        var posts = mergeById(local.posts, remote && remote.posts);
        var reels = mergeById(local.reels, remote && remote.reels);
        var people = local.people.slice();
        ((remote && remote.people) || []).forEach(function (rp) {
            if (!people.some(function (p) { return p.name.toLowerCase() === String(rp.name).toLowerCase(); }))
                people.push(rp);
        });
        var hashtags = local.hashtags.slice();
        ((remote && remote.hashtags) || []).forEach(function (rt) {
            if (!hashtags.some(function (t) { return t.tag === rt.tag; }))
                hashtags.push(rt);
        });
        var counts = { all: posts.length + reels.length + people.length + hashtags.length,
            posts: posts.length, videos: reels.length, reels: reels.length,
            people: people.length, hashtags: hashtags.length };
        var types = [['all', 'All'], ['posts', 'Posts'], ['videos', 'Videos'],
            ['reels', 'Reels'], ['people', 'People'], ['hashtags', 'Hashtags']];
        var recent = recentSearches();
        var showPosts = searchType === 'all' || searchType === 'posts';
        var showReels = searchType === 'all' || searchType === 'videos' || searchType === 'reels';
        var showPeople = searchType === 'all' || searchType === 'people';
        var showTags = searchType === 'all' || searchType === 'hashtags';
        main.innerHTML = '<h1>Search</h1>' +
            '<form id="searchForm" class="searchbar"><span aria-hidden="true">⌕</span>' +
            '<input id="searchInput" type="search" autocomplete="off" ' +
            'placeholder="Search posts, videos, people, #hashtags…" value="' + esc(q) + '" aria-label="Search Rowdy Social">' +
            (q ? '<button type="button" class="searchclear" id="searchClear" aria-label="Clear search">✕</button>' : '') +
            '<button class="btn small">Search</button></form>' +
            '<p class="hint">' + (db.mode === 'kids'
            ? 'Kids Safe search: only Kids Safe posts, videos and people. No outside results.'
            : (base ? 'Searching this device + your connected backend.' : 'Searching this device. Connect a backend on Languages to search it too.')) + '</p>' +
            (!q && recent.length ? '<div class="tagrow"><span class="hint">Recent:</span>' +
                recent.map(function (r) { return '<button class="tag" data-recent="' + esc(r) + '">' + esc(r) + '</button>'; }).join('') +
                '<button class="tag" id="clearRecent">Clear</button></div>' : '') +
            '<div class="searchfilters"><div class="tagrow" role="tablist" aria-label="Search filters">' +
            types.map(function (t) {
                return '<button role="tab" class="tag' + (searchType === t[0] ? ' on' : '') +
                    '" data-searchtype="' + t[0] + '">' + t[1] + ' · ' + counts[t[0]] + '</button>';
            }).join('') + '</div>' +
            '<label class="hint">Sort <select id="searchSort" class="searchsort">' +
            [['top', 'Top'], ['recent', 'Recent'], ['liked', 'Most liked']].map(function (o) {
                return '<option value="' + o[0] + '"' + (searchSort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
            }).join('') + '</select></label></div>' +
            (q && !counts.all ? '<section class="card empty">No results for “' + esc(q) +
                '”. Try a hashtag like #rowdy, a name, or one word.</section>' : '') +
            (showTags && hashtags.length ? '<h2>' + (q ? 'Hashtags' : 'Trending hashtags') + '</h2><div class="tagrow">' +
                hashtags.map(function (t) {
                    return '<a class="tag" href="search.html?q=' + encodeURIComponent(t.tag) + '">' +
                        esc(t.tag) + ' · ' + t.count + '</a>';
                }).join('') + '</div>' : '') +
            (showPeople && people.length ? '<h2>People</h2>' + people.map(function (person) {
                var following = me().following.indexOf(person.name) !== -1;
                return '<section class="card personrow">' + avatar(person.name, person.sample ? '#64748b' : me().profile.color, 48) +
                    '<div class="who"><strong>' + esc(person.name) + '</strong>' +
                    (person.sample ? ' <span class="samplebadge">SAMPLE</span>' : '') +
                    '<br><small>' + esc(person.handle) + ' · ' + person.posts + ' posts · ' + person.reels + ' reels</small>' +
                    (person.bio ? '<br><small>' + esc(person.bio) + '</small>' : '') + '</div>' +
                    (person.name !== me().profile.name
                        ? '<button class="btn small ghost searchfollow" data-author="' + esc(person.name) + '">' +
                            (following ? 'Following' : 'Follow') + '</button>' : '') + '</section>';
            }).join('') : '') +
            (showReels && reels.length ? '<h2>Videos &amp; Reels</h2><div class="searchreels">' +
                reels.map(function (r) {
                    var localReel = me().reels.filter(function (x) { return x.id === r.id; })[0];
                    var c1 = localReel ? localReel.color1 : '#7c3aed', c2 = localReel ? localReel.color2 : '#111827';
                    return '<a class="searchreel" href="reels.html" style="background:linear-gradient(160deg,' +
                        esc(c1) + ',' + esc(c2) + ')"><span class="reelplay">▶</span>' +
                        '<strong>' + esc(r.author) + '</strong>' + (r.sample ? ' <span class="samplebadge">SAMPLE</span>' : '') +
                        '<small>' + esc(r.caption) + '</small><small>♥ ' + (r.likes || []).length +
                        ' · 💬 ' + (r.comments || []).length + '</small></a>';
                }).join('') + '</div>' : '') +
            (showPosts && posts.length ? '<h2>Posts</h2>' + posts.map(function (p) {
                return me().posts.some(function (x) { return x.id === p.id; })
                    ? postCard(p)
                    : '<article class="post"><header>' + avatar(p.author, '#64748b') +
                        '<div class="who"><strong>' + esc(p.author) + '</strong><br><small>from your backend</small></div></header>' +
                        '<div class="postbody"><p class="posttext">' + esc(p.text) + '</p>' +
                        '<p class="likeline">♥ ' + (p.likes || []).length + ' · 💬 ' + (p.comments || []).length + '</p></div></article>';
            }).join('') : '');
        wirePosts(main);
        var form = document.getElementById('searchForm');
        form.onsubmit = function (e) {
            e.preventDefault();
            var v = document.getElementById('searchInput').value.trim();
            rememberSearch(v);
            history.replaceState(null, '', 'search.html' + (v ? '?q=' + encodeURIComponent(v) : ''));
            searchBackend = null;
            searchBackendKey = '';
            renderSearch();
        };
        var searchInput = document.getElementById('searchInput');
        searchInput.oninput = function () {
            var v = searchInput.value, pos = searchInput.selectionStart;
            history.replaceState(null, '', 'search.html' + (v.trim() ? '?q=' + encodeURIComponent(v.trim()) : ''));
            searchBackend = null;
            searchBackendKey = '';
            renderSearch();
            var next = document.getElementById('searchInput');
            next.focus();
            if (pos !== null)
                next.setSelectionRange(pos, pos);
        };
        var clear = document.getElementById('searchClear');
        if (clear)
            clear.onclick = function () {
                history.replaceState(null, '', 'search.html');
                searchBackend = null;
                searchBackendKey = '';
                renderSearch();
                document.getElementById('searchInput').focus();
            };
        main.querySelectorAll('[data-searchtype]').forEach(function (b) {
            b.onclick = function () {
                searchType = b.getAttribute('data-searchtype');
                searchBackend = null;
                searchBackendKey = '';
                renderSearch();
            };
        });
        document.getElementById('searchSort').onchange = function (e) {
            searchSort = e.target.value;
            searchBackend = null;
            searchBackendKey = '';
            renderSearch();
        };
        main.querySelectorAll('[data-recent]').forEach(function (b) {
            b.onclick = function () {
                history.replaceState(null, '', 'search.html?q=' + encodeURIComponent(b.getAttribute('data-recent')));
                searchBackend = null;
                searchBackendKey = '';
                renderSearch();
            };
        });
        var clearRecent = document.getElementById('clearRecent');
        if (clearRecent)
            clearRecent.onclick = function () {
                try {
                    localStorage.removeItem('rowdyRecentSearches');
                }
                catch (e) { /* ignore */ }
                renderSearch();
            };
        main.querySelectorAll('.searchfollow').forEach(function (b) {
            b.onclick = function () {
                var author = b.getAttribute('data-author');
                var i = me().following.indexOf(author);
                if (i !== -1) {
                    me().following.splice(i, 1);
                    save();
                    renderSearch();
                    return;
                }
                var check = C.canFollow(ctx(), author);
                if (!check.ok) {
                    toast(check.reason);
                    return;
                }
                me().following.push(author);
                save();
                renderSearch();
                toast('Following ' + author);
            };
        });
    }
    function renderReels() {
        var reels = me().reels.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
        main.innerHTML = '<h1>Reels</h1><p class="sub">Vertical short video. Sample reels are labelled; ' +
            'add your own video file in <a href="create.html">Create</a>.</p><div class="reels">' +
            reels.map(function (r) {
                var liked = r.likes.indexOf(me().profile.handle) !== -1;
                return '<section class="reel" data-id="' + r.id + '">' +
                    (r.videoUrl ? '<video src="' + r.videoUrl + '" controls loop playsinline></video>'
                        : '<div class="reelart" style="background:linear-gradient(160deg,' + esc(r.color1) + ',' + esc(r.color2) + ')">' +
                            '<span class="reelplay">▶</span><span class="reelsample">' + (r.sample ? 'SAMPLE REEL' : 'YOUR REEL') + '</span></div>') +
                    '<div class="reelmeta"><strong>' + esc(r.author) + '</strong>' +
                    (r.sample ? ' <span class="samplebadge">SAMPLE</span>' : '') +
                    '<p>' + esc(r.caption) + '</p>' +
                    '<div class="actions"><button class="act reellike' + (liked ? ' liked' : '') + '">♥ <span>' + r.likes.length + '</span></button>' +
                    '<span class="act">💬 ' + r.comments.length + '</span></div>' +
                    '<form class="reelcomment"><input maxlength="' + C.MAX_COMMENT_CHARS + '" placeholder="Comment on this reel…">' +
                    '<button class="btn small">Post</button></form>' +
                    r.comments.map(function (c) { return '<div class="comment"><strong>' + esc(c.author) + '</strong> ' + esc(c.text) + '</div>'; }).join('') +
                    '</div></section>';
            }).join('') + '</div>';
        main.querySelectorAll('.reel').forEach(function (card) {
            var id = card.getAttribute('data-id');
            function find() { return me().reels.filter(function (r) { return r.id === id; })[0]; }
            card.querySelector('.reellike').onclick = function () {
                C.toggleLike(find(), me().profile.handle);
                save();
                renderReels();
            };
            card.querySelector('.reelcomment').onsubmit = function (e) {
                e.preventDefault();
                var gate = C.canComment(ctx());
                if (!gate.ok) {
                    toast(gate.reason);
                    return;
                }
                var r = C.addComment(find(), db.mode, me().profile.name, card.querySelector('input').value);
                if (!r.ok) {
                    toast(r.reason);
                    return;
                }
                save();
                renderReels();
            };
        });
    }
    function renderCreate() {
        main.innerHTML = '<h1>Create</h1><p class="sub">Post to the ' +
            (db.mode === 'kids' ? 'Kids Safe' : 'Adult') + ' feed, add a story, or add a reel.</p>' +
            composerHTML() +
            '<section class="card"><h2>Story</h2><form id="storyForm">' +
            '<input id="storyText" maxlength="' + C.MAX_STORY_CHARS + '" placeholder="Story text…">' +
            '<button class="btn">Post story</button></form></section>' +
            '<section class="card"><h2>Reel (vertical video)</h2><form id="reelForm">' +
            '<input id="reelCaption" maxlength="' + C.MAX_REEL_CAPTION + '" placeholder="Reel caption #hashtags">' +
            '<label class="btn ghost small">🎬 Video file<input type="file" id="reelVideo" accept="video/*" hidden></label>' +
            '<span id="reelName" class="hint"></span><button class="btn">Post reel</button>' +
            '<p class="hint">Your video plays this session from your file. Big videos are not stored in the browser — ' +
            'hosted uploads need the Rowdy Social backend connected.</p></form></section>';
        wireComposer(main);
        document.getElementById('storyForm').onsubmit = function (e) {
            e.preventDefault();
            var text = document.getElementById('storyText').value;
            if (db.mode === 'kids' && C.containsBlocked(text).length) {
                toast('Kids Safe blocked some words.');
                return;
            }
            if (!C.cleanText(text)) {
                toast('Write story text first.');
                return;
            }
            var story2 = { id: C.makeId('story'), author: me().profile.name,
                text: C.cleanText(text, C.MAX_STORY_CHARS), color: me().profile.color, createdAt: Date.now(), sample: false };
            me().stories.unshift(story2);
            save();
            syncAction('/api/stories', { id: story2.id, mode: db.mode, author: story2.author, text: story2.text });
            toast('Story posted.');
            location.href = 'index.html';
        };
        var videoUrl = null;
        document.getElementById('reelVideo').onchange = function (e) {
            var f = e.target.files[0];
            if (!f)
                return;
            document.getElementById('reelName').textContent = f.name;
            videoUrl = URL.createObjectURL(f);
        };
        document.getElementById('reelForm').onsubmit = function (e) {
            e.preventDefault();
            var caption = C.cleanText(document.getElementById('reelCaption').value, C.MAX_REEL_CAPTION);
            if (!caption && !videoUrl) {
                toast('Add a caption or a video file.');
                return;
            }
            if (db.mode === 'kids' && C.containsBlocked(caption).length) {
                toast('Kids Safe blocked some words.');
                return;
            }
            me().reels.unshift({ id: C.makeId('reel'), author: me().profile.name,
                caption: caption || 'My reel', color1: me().profile.color, color2: '#111827',
                videoUrl: videoUrl, likes: [], comments: [], sample: false, createdAt: Date.now() });
            save();
            toast('Reel posted.');
            location.href = 'reels.html';
        };
    }
    function renderProfile() {
        var p = me().profile;
        var mine = me().posts.filter(function (x) { return !x.sample; });
        var likes = mine.reduce(function (n, x) { return n + x.likes.length; }, 0);
        var nickname = p.handle.replace('@', '');
        var notifCount = mine.reduce(function (n, x) { return n + x.likes.length + x.comments.length; }, 0);
        var sampleTiles = me().posts.filter(function (x) { return x.sample && x.photo; });
        main.innerHTML = '<div class="profiletop"><a class="nickname" href="login.html">' + esc(nickname) +
            ' <span aria-hidden="true">⌄</span></a>' +
            '<button class="hamburger" id="profileMenuBtn" aria-label="Profile menu">☰' +
            (notifCount ? '<b class="reddot"></b>' : '') + '</button></div>' +
            '<div class="profilemenu" id="profileMenu" hidden>' +
            '<a href="activity.html">♡ Activity</a><a href="messages.html">➤ Messages</a>' +
            '<a href="login.html">Login — email, Google, GitHub</a><a href="safety.html">Kids + Parents</a>' +
            '<a href="about.html">About</a><a href="contact.html">Contact</a></div>' +
            '<section class="profilehead2"><div class="avatarwrap">' + avatar(p.name, '#d4d4d8', 86) +
            '<a class="avatarplus" href="create.html" aria-label="Add story">＋</a></div>' +
            '<div class="profilestats">' +
            '<span><strong>' + mine.length + '</strong><small>Posts</small></span>' +
            '<span><strong>' + me().following.length + '</strong><small>Following</small></span>' +
            '<span><strong>' + me().saved.length + '</strong><small>Saved</small></span></div></section>' +
            '<div class="profilebio"><strong>' + esc(p.name) + '</strong>' +
            '<p>' + esc(p.bio) + '</p><p class="mutedline">' + esc(p.handle) +
            (p.isPrivate ? ' · 🔒 Private' : ' · Public') + ' · ' + (db.mode === 'kids' ? 'Kids Safe' : 'Adult') +
            ' · ' + likes + ' likes received</p></div>' +
            '<button class="editprofilebtn" id="editProfileBtn">Edit Profile</button>' +
            '<section class="card editsection" id="editSection" hidden><form id="profileForm" class="formgrid">' +
            '<label>Name<input id="pfName" value="' + esc(p.name) + '"></label>' +
            '<label>Handle<input id="pfHandle" value="' + esc(p.handle) + '"></label>' +
            '<label>Bio<input id="pfBio" value="' + esc(p.bio) + '"></label>' +
            '<label>Color<input id="pfColor" type="color" value="' + esc(p.color) + '"></label>' +
            '<label class="check"><input type="checkbox" id="pfPrivate"' + (p.isPrivate ? ' checked' : '') +
            (db.mode === 'kids' ? ' disabled' : '') + '> Private account' +
            (db.mode === 'kids' ? ' (always on in Kids Safe)' : '') + '</label>' +
            '<button class="btn">Save profile</button></form>' +
            '<p class="hint">Profile is saved on this device. No fake followers here.</p></section>' +
            '<div class="highlighthead"><strong>Story Highlights</strong>' +
            '<p>Keep your favorite stories on your profile.</p></div>' +
            '<div class="highlights"><a class="highlight" href="create.html"><span class="ring add">＋</span><small>New</small></a>' +
            me().stories.map(function (st) {
                return '<button class="highlight" data-hl="' + esc(st.text) + '"><span class="ring highlightring" style="background:' + esc(st.color) + '">' + esc(st.author.charAt(0)) + '</span><small>' + esc(st.sample ? 'Sample' : st.author) + '</small></button>';
            }).join('') + '</div>' +
            '<div class="profiletabs">' + [['posts', '▦', 'Posts'], ['reels', '▶', 'Reels'], ['saved', '⌖', 'Tagged']].map(function (t) {
            return '<button data-ptab="' + t[0] + '" title="' + t[2] + '" aria-label="' + t[2] + '" class="' + (profileTab === t[0] ? 'on' : '') + '">' + t[1] + '</button>';
        }).join('') + '</div>' +
            (profileTab === 'reels'
                ? '<div class="profilegrid">' + me().reels.map(function (r) { return '<a class="gridtile reel" href="reels.html" style="background:linear-gradient(160deg,' + esc(r.color1) + ',' + esc(r.color2) + ')"><span>▶</span><small>' + esc(r.caption.slice(0, 40)) + (r.sample ? ' · SAMPLE' : '') + '</small></a>'; }).join('') + '</div>'
                : profileTab === 'saved'
                    ? (me().posts.filter(function (x) { return me().saved.indexOf(x.id) !== -1; }).length
                        ? me().posts.filter(function (x) { return me().saved.indexOf(x.id) !== -1; }).map(postCard).join('')
                        : '<section class="card empty">No tagged posts yet — posts you save show here.</section>')
                    : '<div class="profilegrid">' + (mine.length ? mine.map(function (x, i) {
                        var grads = ['linear-gradient(150deg,#fde68a,#f97316,#ef4444)', 'linear-gradient(150deg,#fb923c,#ec4899,#8b5cf6)', 'linear-gradient(150deg,#f43f5e,#a855f7,#4f46e5)', 'linear-gradient(150deg,#facc15,#f97316,#db2777)'];
                        return x.photo ? '<figure class="gridtile"><img alt="Your post" src="' + x.photo + '"><figcaption>♥ ' + x.likes.length + ' · 💬 ' + x.comments.length + '</figcaption></figure>'
                            : '<figure class="gridtile gradienttile" style="background:' + grads[i % 4] + '"><figcaption class="always">' + esc(x.text.slice(0, 40)) + ' · ♥ ' + x.likes.length + '</figcaption></figure>';
                    }).join('')
                        : sampleTiles.map(function (x) { return '<figure class="gridtile"><img alt="Sample post" src="' + x.photo + '"><figcaption class="always">SAMPLE · ♥ ' + x.likes.length + '</figcaption></figure>'; }).join('')) + '</div>' +
                        (mine.length ? mine.map(postCard).join('') : '<section class="card empty firstpost"><div class="firstposticon">📸</div><h2>No posts yet</h2><p>Share your first photo or short post with Rowdy Social.</p><a class="firstpostbtn" href="create.html"><span class="firstpostplus">＋</span> Create your first post</a></section>'));
        wirePosts(main);
        var eb = document.getElementById('editProfileBtn');
        if (eb)
            eb.onclick = function () { var es = document.getElementById('editSection'); es.hidden = !es.hidden; };
        var mb = document.getElementById('profileMenuBtn');
        if (mb)
            mb.onclick = function () { var pm = document.getElementById('profileMenu'); pm.hidden = !pm.hidden; };
        main.querySelectorAll('[data-ptab]').forEach(function (b) { b.onclick = function () { profileTab = b.getAttribute('data-ptab'); renderProfile(); }; });
        main.querySelectorAll('[data-hl]').forEach(function (b) { b.onclick = function () { toast(b.getAttribute('data-hl')); }; });
        document.getElementById('profileForm').onsubmit = function (e) {
            e.preventDefault();
            p.name = C.cleanText(document.getElementById('pfName').value, 40) || p.name;
            var h = C.cleanText(document.getElementById('pfHandle').value, 30).replace(/\s/g, '');
            p.handle = h.charAt(0) === '@' ? h : '@' + h;
            p.bio = C.cleanText(document.getElementById('pfBio').value, 160);
            p.color = document.getElementById('pfColor').value;
            p.isPrivate = db.mode === 'kids' ? true : document.getElementById('pfPrivate').checked;
            save();
            chrome();
            renderProfile();
            toast('Profile saved.');
        };
    }
    function renderActivity() {
        var mine = me().posts.filter(function (x) { return !x.sample; });
        var rows = mine.filter(function (x) { return x.likes.length || x.comments.length; }).map(function (x) {
            return '<section class="card activityrow"><span class="activityheart">♡</span><div><strong>' +
                x.likes.length + ' likes · ' + x.comments.length + ' comments</strong><p class="hint">“' +
                esc(x.text.slice(0, 80)) + '”</p></div></section>';
        }).join('');
        main.innerHTML = '<h1>Activity</h1><p class="sub">Likes and comments on your posts.</p>' +
            (rows || '<section class="card empty">No activity yet. Likes and comments on your posts show here.</section>');
    }
    function renderMessages() {
        if (db.mode === 'kids' && !db.parental.approvedContacts.length) {
            main.innerHTML = '<h1>Messages</h1><section class="card empty"><h2>🛡 Kids Safe messages are off for strangers</h2>' +
                '<p>Kids cannot message strangers. A parent can approve contacts in ' +
                '<a href="safety.html">Kids + Parents</a>. Until then, there is nobody to message here — by design.</p></section>';
            return;
        }
        main.innerHTML = '<h1>Messages</h1><p class="sub">' + (db.mode === 'kids'
            ? 'Only parent-approved contacts can be messaged.'
            : (apiUrl() ? 'Live messages: sent in real time to people connected to your backend.'
                : 'Device-only threads for now: connect a backend on the Languages page for real-time messages.')) + '</p>' +
            '<p class="hint" id="presenceLine"></p><p class="hint typingline" id="typingLine"></p>' +
            '<section class="card"><form id="threadForm" class="formgrid">' +
            '<label>Message who?<input id="threadTo" placeholder="' +
            (db.mode === 'kids' ? 'Parent-approved name' : 'Name or @handle') + '"></label>' +
            '<label>Message<input id="threadText" placeholder="Write a message…"></label>' +
            '<button class="btn">Send (this device)</button></form></section>' +
            me().threads.map(function (t) {
                return '<section class="card thread"><h3>' + esc(t.to) + '</h3>' +
                    t.messages.map(function (m) {
                        return '<div class="bubble' + (m.from === 'me' ? ' mine' : '') + '">' + esc(m.text) +
                            '<small>' + ago(m.createdAt) + ' ago</small></div>';
                    }).join('') + '</section>';
            }).join('');
        updatePresenceLine();
        var typingTimer = null;
        document.getElementById('threadText').oninput = function () {
            var toEl = document.getElementById('threadTo');
            if (toEl.value.trim())
                sendRealtime({ type: 'typing', to: toEl.value.trim(), typing: true });
            clearTimeout(typingTimer);
            typingTimer = setTimeout(function () {
                if (toEl.value.trim())
                    sendRealtime({ type: 'typing', to: toEl.value.trim(), typing: false });
            }, 2500);
        };
        document.getElementById('threadForm').onsubmit = function (e) {
            e.preventDefault();
            var to = C.cleanText(document.getElementById('threadTo').value, 40);
            var text = C.cleanText(document.getElementById('threadText').value, 500);
            if (!to || !text) {
                toast('Add who + a message.');
                return;
            }
            var gate = C.canDM(ctx(), to);
            if (!gate.ok) {
                toast(gate.reason);
                return;
            }
            if (db.mode === 'kids' && C.containsBlocked(text).length) {
                toast('Kids Safe blocked some words.');
                return;
            }
            var thread = me().threads.filter(function (t) { return t.to.toLowerCase() === to.toLowerCase(); })[0];
            if (!thread) {
                thread = { id: C.makeId('thread'), to: to, messages: [] };
                me().threads.unshift(thread);
            }
            var msgId = C.makeId('msg');
            thread.messages.push({ from: 'me', text: text, createdAt: Date.now(), id: msgId });
            save();
            if (!sendRealtime({ type: 'message.send', id: msgId, to: to, text: text }))
                syncAction('/api/messages', { id: msgId, mode: db.mode, from: me().profile.handle, to: to, text: text });
            sendRealtime({ type: 'typing', to: to, typing: false });
            renderMessages();
            toast(apiUrl() ? 'Sent live.' : 'Saved on this device.');
        };
    }
    function renderSafety() {
        var par = db.parental;
        main.innerHTML = '<h1>Kids + Parents</h1><p class="sub">Kids Safe is a separate mode with its own feed, ' +
            'profile and rules. Adult posts never show in Kids Safe.</p>' +
            '<div class="grid2">' +
            '<section class="card"><h2>Kids Safe rules (always on)</h2><ul class="rules">' +
            '<li>🔒 Private profile by default — cannot be made public in Kids Safe</li>' +
            '<li>✉ No messages with strangers — parent-approved contacts only</li>' +
            '<li>👥 Follow only people a parent approves</li>' +
            '<li>🚫 No outside links in kids posts</li>' +
            '<li>🧹 Word filter on posts, comments, stories and reels</li>' +
            '<li>🗂 Separate feed/data from Adult mode</li></ul>' +
            '<button class="btn" id="enterKids">Enter Kids Safe mode</button></section>' +
            '<section class="card"><h2>Parental controls</h2><form id="parentForm" class="formgrid">' +
            '<label>Parent PIN (to leave Kids Safe / change controls)<input id="parPin" type="password" inputmode="numeric" placeholder="' +
            (par.pinHash ? 'PIN is set — type to change' : 'Set a 4+ digit PIN') + '"></label>' +
            '<label>Approved contacts (comma separated names)<input id="parContacts" value="' +
            esc(par.approvedContacts.join(', ')) + '" placeholder="Mom, Dad, Cousin Sam"></label>' +
            '<label class="check"><input type="checkbox" id="parComments"' + (par.commentsOn ? ' checked' : '') +
            '> Allow comments in Kids Safe</label>' +
            '<label>Screen time limit (minutes, 0 = no limit)<input id="parScreen" type="number" min="0" max="600" value="' +
            par.screenMinutes + '"></label>' +
            '<button class="btn">Save parental controls</button></form>' +
            '<p class="hint">Controls are saved on this device with the PIN hashed. A public launch also needs ' +
            'real parent accounts, age checks and human moderation — see docs/SAFETY.md in the project.</p></section></div>';
        document.getElementById('enterKids').onclick = function () { setMode('kids'); };
        document.getElementById('parentForm').onsubmit = function (e) {
            e.preventDefault();
            if (par.pinHash) {
                var current = prompt('Current parent PIN to change controls:');
                if (!C.checkPin(current || '', par.pinHash)) {
                    toast('Wrong PIN. Controls not changed.');
                    return;
                }
            }
            var pin = document.getElementById('parPin').value.trim();
            if (pin) {
                if (pin.length < 4) {
                    toast('PIN needs 4+ digits.');
                    return;
                }
                par.pinHash = C.hashPin(pin);
            }
            par.approvedContacts = document.getElementById('parContacts').value
                .split(',').map(function (s) { return s.trim(); }).filter(Boolean);
            par.commentsOn = document.getElementById('parComments').checked;
            par.screenMinutes = Math.max(0, parseInt(document.getElementById('parScreen').value, 10) || 0);
            save();
            toast('Parental controls saved.');
        };
    }
    var session = null;
    try {
        session = JSON.parse(localStorage.getItem('rowdySession.v1') || 'null');
    }
    catch (e) {
        session = null;
    }
    function saveSession(next) {
        session = next;
        try {
            if (next)
                localStorage.setItem('rowdySession.v1', JSON.stringify(next));
            else
                localStorage.removeItem('rowdySession.v1');
        }
        catch (e) { /* storage unavailable */ }
        if (next) {
            db.adult.profile.name = next.user.name;
            if (next.user.handle)
                db.adult.profile.handle = next.user.handle;
            save();
        }
    }
    function localAccounts() {
        try {
            return JSON.parse(localStorage.getItem('rowdyAccounts.v1') || '[]');
        }
        catch (e) {
            return [];
        }
    }
    function saveLocalAccounts(list) {
        try {
            localStorage.setItem('rowdyAccounts.v1', JSON.stringify(list));
        }
        catch (e) { /* ignore */ }
    }
    function hashLocal(password, salt) {
        var subtle = (window.crypto && window.crypto.subtle) || null;
        if (!subtle) { // non-secure context fallback: iterated FNV, still never plain
            var h = 2166136261, text = salt + ':' + password;
            for (var round = 0; round < 10000; round++)
                for (var i = 0; i < text.length; i++) {
                    h ^= text.charCodeAt(i);
                    h = Math.imul(h, 16777619);
                }
            return Promise.resolve('fnv' + (h >>> 0).toString(16));
        }
        var data = new TextEncoder().encode(salt + ':' + password);
        var chain = subtle.digest('SHA-256', data);
        for (var n = 0; n < 99; n++)
            chain = chain.then(function (buf) { return subtle.digest('SHA-256', buf); });
        return chain.then(function (buf) {
            return Array.from(new Uint8Array(buf)).map(function (b) {
                return b.toString(16).padStart(2, '0');
            }).join('');
        });
    }
    function authApi(path, body, token) {
        var base = apiUrl();
        return fetch(base.replace(/\/$/, '') + path, {
            method: body ? 'POST' : 'GET',
            headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}),
            body: body ? JSON.stringify(body) : undefined
        }).then(function (r) {
            return r.json().catch(function () { return {}; }).then(function (j) {
                if (!r.ok)
                    throw new Error(j.error || ('Backend said ' + r.status));
                return j;
            });
        });
    }
    /* Ji-supplied animated background video for login/signup:
       assets/login-bg.mp4, muted autoplay loop, poster fallback. */
    function parkScene() {
        return '<div class="authbgvideo" aria-hidden="true">' +
            '<video autoplay muted loop playsinline preload="auto" tabindex="-1" ' +
            'poster="assets/login-bg-poster.jpg">' +
            '<source src="assets/login-bg.mp4" type="video/mp4"></video>' +
            '<span class="authbgshade"></span></div>';
    }
    function renderLogin() {
        var backend = apiUrl();
        if (session) {
            main.innerHTML = '<div class="loginwrap">' + parkScene() + '' +
                '<div class="logincard"><div class="loginlogo"><img src="assets/logo.png?v=ultra-8c0bb948" alt="Rowdy Social logo" width="62" height="62"></div><h1>Account</h1>' +
                '<div class="railprofile loginprofile">' + avatar(session.user.name, me().profile.color, 56) +
                '<div><strong>' + esc(session.user.name) + '</strong><br><small>' +
                esc(session.user.handle) + (session.user.email ? ' · ' + esc(session.user.email) : '') +
                '</small></div></div>' +
                '<p class="sub">Signed in with <strong>' + esc(session.user.providers.join(' + ')) +
                '</strong> · ' + (session.source === 'backend'
                ? 'account on your connected backend (' + esc(backend) + ')'
                : 'device-local account in this browser') + '.</p>' +
                '<p class="hint">Kids Safe uses this adult/parent account — kids do not ' +
                'create their own Google/GitHub accounts.</p>' +
                '<div class="composerrow"><a class="btn" href="profile.html">Go to profile</a>' +
                '<button class="btn ghost" id="signOut">Sign out</button></div>' +
                '<p class="hint" id="authStatus"></p></div></div>';
            document.getElementById('signOut').onclick = function () {
                var done = function () { saveSession(null); chrome(); renderLogin(); toast('Signed out.'); };
                if (session && session.source === 'backend' && backend)
                    authApi('/api/auth/logout', {}, session.token).then(done).catch(done);
                else
                    done();
            };
            return;
        }
        /* Cool login screen like Ji's photo: blue waves, centered card,
           Username or E-mail + Password, Forgot password?, green Login
           button, black Google button, Register link — plus the Adult |
           Kids Safe toggle and GitHub. Google/GitHub stay setup-needed
           honest until Ji's OAuth apps are on a hosted backend. */
        var type = /[?&]type=kids/.test(location.search) || db.mode === 'kids' ? 'kids' : 'adult';
        function draw() {
            var kids = type === 'kids';
            main.innerHTML = '<div class="loginwrap">' + parkScene() + '' +
                '<div class="logincard">' +
                '<div class="loginlogo"><img src="assets/logo.png?v=ultra-8c0bb948" alt="Rowdy Social logo" width="62" height="62"></div><h1>Welcome Back</h1>' +
                '<p class="loginsub">Log in to Rowdy Social</p>' +
                '<nav class="authtabs" aria-label="Login or sign up"><a class="on" href="login.html">Login</a><a href="signup.html">Sign Up</a></nav>' +
                '<div class="signuptoggle logintoggle" role="group" aria-label="Account type">' +
                '<button type="button" id="loginAdult" class="signuptogglebtn' + (!kids ? ' on adult' : '') +
                '" aria-pressed="' + (!kids) + '">Adult</button>' +
                '<button type="button" id="loginKids" class="signuptogglebtn' + (kids ? ' on kids' : '') +
                '" aria-pressed="' + kids + '">Kids Safe</button></div>' +
                (kids ? '<p class="loginnote">🛡 Parent sign-in for Kids Safe. Kids do not create ' +
                    'their own Google/GitHub accounts.</p>' : '') +
                '<form id="loginForm" class="loginform" aria-label="Sign in with email">' +
                '<label class="loginfield"><span aria-hidden="true">👤</span>' +
                '<input id="loginEmail" type="text" autocomplete="username" required ' +
                'placeholder="' + (kids ? 'Parent username or E-mail' : 'Username or E-mail') + '"></label>' +
                '<label class="loginfield"><span aria-hidden="true">🔑</span>' +
                '<input id="loginPassword" type="password" autocomplete="current-password" required ' +
                'placeholder="Password"></label>' +
                '<div class="loginforgotrow"><button type="button" class="loginforgot" id="forgotBtn">' +
                'Forgot password?</button></div>' +
                '<button class="loginbtn' + (kids ? ' kids' : '') + '">Login</button></form>' +
                '<button class="logingithub" id="githubBtn"><span class="loging">◆</span> Continue with GitHub</button>' +
                '<button class="logingoogle" id="googleBtn"><span class="loging">G</span> Continue with Google</button>' +
                '<button class="loginemail" id="emailBtn" type="button"><span class="loging">✉</span> Continue with Email</button>' +
                '<p class="loginregister">Not a member yet? <a href="signup.html' +
                (kids ? '?type=kids' : '') + '">Register</a></p>' +
                '<p class="hint loginstatus" id="oauthStatus">Checking Google/GitHub setup…</p>' +
                '<p class="hint loginstatus" id="authStatus"></p>' +
                '<p class="hint loginstatus">' + (backend
                ? 'Accounts live on your connected backend.'
                : 'No backend connected: email accounts are <strong>device-local</strong> in this browser.') +
                ' Passwords are hashed, never stored plain.</p>' +
                '</div></div>';
            document.getElementById('loginAdult').onclick = function () { type = 'adult'; draw(); };
            document.getElementById('loginKids').onclick = function () { type = 'kids'; draw(); };
            function status(msg) {
                var el = document.getElementById('authStatus');
                if (el)
                    el.textContent = msg;
            }
            function oauthStatus(msg) {
                var el = document.getElementById('oauthStatus');
                if (el)
                    el.textContent = msg;
            }
            document.getElementById('forgotBtn').onclick = function () {
                status('Password reset is not ready yet — it needs a mail sender (docs/AUTH.md). ' +
                    'Sign in with Google/GitHub if you used those, or create a new account.');
            };
            function oauth(provider) {
                var label = provider === 'google' ? 'Google' : 'GitHub';
                if (!backend) {
                    oauthStatus(label + ' is setup-needed: connect the Node/Python backend ' +
                        '(Languages page), then add your ' + label + ' OAuth client ID/secret to its env. ' +
                        'Email sign-in works now.');
                    return;
                }
                authApi('/api/auth/providers').then(function (j) {
                    var info = j.providers[provider];
                    if (!info || info.setupNeeded) {
                        oauthStatus(label + ' is setup-needed on your backend: set ' +
                            (info ? info.env.join(' + ') : 'the OAuth env vars') +
                            ' and use callback ' + backend + (info ? info.callbackPath : '') +
                            ' in your ' + label + ' OAuth app. See docs/AUTH.md.');
                        return;
                    }
                    location.href = backend.replace(/\/$/, '') + '/api/auth/' + provider;
                }).catch(function (e) { oauthStatus('Could not check backend: ' + e.message); });
            }
            document.getElementById('emailBtn').onclick = function () { document.getElementById('loginEmail').focus(); document.getElementById('loginForm').scrollIntoView({ behavior: 'smooth', block: 'center' }); };
            document.getElementById('googleBtn').onclick = function () { oauth('google'); };
            document.getElementById('githubBtn').onclick = function () { oauth('github'); };
            if (!backend)
                oauthStatus('Google/GitHub: setup-needed (connect a backend + OAuth app). Email works now.');
            else
                authApi('/api/auth/providers').then(function (j) {
                    var g = j.providers.google, gh = j.providers.github;
                    oauthStatus('Google: ' + (g.configured ? 'ready ✓' : 'setup-needed') +
                        ' · GitHub: ' + (gh.configured ? 'ready ✓' : 'setup-needed') +
                        ' · Email: ready ✓');
                }).catch(function () { oauthStatus('Backend not reachable — email will use this device only if you disconnect it.'); });
            document.getElementById('loginForm').onsubmit = function (e) {
                e.preventDefault();
                var ident = document.getElementById('loginEmail').value.trim().toLowerCase();
                var password = document.getElementById('loginPassword').value;
                var finish = function (user, token, source) {
                    if (user.accountType === 'kids' || kids) {
                        db.mode = 'kids';
                        db.kidsStartedAt = Date.now();
                        if (user.kidName) {
                            db.kids.profile.name = user.kidName;
                            db.kids.profile.isPrivate = true;
                        }
                    }
                    else
                        db.mode = 'adult';
                    saveSession({ token: token, user: user, source: source });
                    save();
                    chrome();
                    renderLogin();
                    toast('Welcome back, ' + user.name + '!');
                };
                if (backend) {
                    status('Signing in…');
                    authApi('/api/auth/login', { email: ident, identifier: ident, password: password })
                        .then(function (j) { finish(j.user, j.token, 'backend'); })
                        .catch(function (err) { status(err.message); });
                    return;
                }
                var account = localAccounts().filter(function (a) {
                    return a.email === ident || a.handle.toLowerCase() === ident ||
                        a.handle.toLowerCase() === '@' + ident || a.name.toLowerCase() === ident;
                })[0];
                if (!account) {
                    status('No device-local account for that username/email. Register first.');
                    return;
                }
                hashLocal(password, account.salt).then(function (hash) {
                    if (hash !== account.hash) {
                        status('Username/email or password is wrong.');
                        return;
                    }
                    finish({ id: 'local_' + account.email, name: account.name, email: account.email,
                        handle: account.handle, providers: account.providers,
                        accountType: account.accountType, kidName: account.kidName }, 'local-' + account.salt, 'device');
                });
            };
        }
        draw();
    }
    /* ---------- create account / signup screen ----------
       Big Adult | Kids Safe toggle like Ji's photo: dark pill, Adult
       selected orange/red, Kids Safe selected green-to-teal.
       Adult = your own account (18+). Kids Safe = a parent/guardian
       creates it with the parent email + parent PIN + kid display name;
       kids never create their own account. */
    function renderSignup() {
        var backend = apiUrl();
        if (session) {
            main.innerHTML = '<h1>Create account</h1><section class="card authcard">' +
                '<p class="sub">You are signed in as <strong>' + esc(session.user.name) +
                '</strong> (' + esc(session.user.accountType === 'kids' ? 'Kids Safe parent account' : 'Adult account') +
                ').</p><div class="composerrow"><a class="btn" href="profile.html">Go to profile</a>' +
                '<a class="btn ghost" href="login.html">Account</a></div></section>';
            return;
        }
        var type = /[?&]type=kids/.test(location.search) || db.mode === 'kids' ? 'kids' : 'adult';
        function draw() {
            var kids = type === 'kids';
            main.innerHTML = '<div class="signupwrap">' + parkScene() + '<div class="logincard signupcard"><div class="loginlogo"><img src="assets/logo.png?v=ultra-8c0bb948" alt="Rowdy Social logo" width="62" height="62"></div><h1>Welcome Back</h1><p class="loginsub">Create your Rowdy Social account</p><nav class="authtabs" aria-label="Login or sign up"><a href="login.html">Login</a><a class="on" href="signup.html">Sign Up</a></nav>' +
                '<div class="signuptoggle" role="group" aria-label="Account type">' +
                '<button type="button" id="signupAdult" class="signuptogglebtn' + (!kids ? ' on adult' : '') +
                '" aria-pressed="' + (!kids) + '">Adult</button>' +
                '<button type="button" id="signupKids" class="signuptogglebtn' + (kids ? ' on kids' : '') +
                '" aria-pressed="' + kids + '">Kids Safe</button></div>' +
                '<p class="sub signupnote">' + (kids
                ? '🛡 A <strong>parent or guardian</strong> creates this account. Kids Safe is private, ' +
                    'parent-approved contacts only, no stranger messages, no outside links.'
                : 'Your own Rowdy Social account — photo posts, stories, reels and short text posts.') + '</p>' +
                '<section class="card authcard"><form id="signupForm" class="formgrid">' +
                '<label>' + (kids ? 'Parent name' : 'Name') +
                '<input id="suName" autocomplete="name" required></label>' +
                (kids ? '<label>Kid display name<input id="suKidName" autocomplete="off" required></label>' : '') +
                '<label>' + (kids ? 'Parent email' : 'Email') +
                '<input id="suEmail" type="email" autocomplete="email" required></label>' +
                '<label>' + (kids ? 'Parent password' : 'Password') + ' (8+ characters)' +
                '<input id="suPassword" type="password" autocomplete="new-password" required></label>' +
                '<label>Confirm password<input id="suConfirm" type="password" autocomplete="new-password" required></label>' +
                (kids ? '<label>Parent PIN (4–8 digits, to leave Kids Safe / change controls)' +
                    '<input id="suPin" type="password" inputmode="numeric" autocomplete="off" required></label>' : '') +
                '<label class="check"><input id="suAgree" type="checkbox"> ' + (kids
                ? 'I am the parent or guardian creating this Kids Safe account.'
                : 'I am 18 or older.') + '</label>' +
                '<button class="btn signupbtn' + (kids ? ' kids' : '') + '">Create ' +
                (kids ? 'Kids Safe' : 'Adult') + ' account</button></form>' +
                '<p class="hint" id="signupStatus"></p>' +
                '<p class="hint">' + (backend
                ? 'Account is created on your connected backend (' + esc(backend) + ').'
                : 'No backend connected: this creates a <strong>device-local</strong> account in this browser. ' +
                    'Connect a backend on the <a href="languages.html">Languages</a> page for backend accounts.') +
                ' Passwords are hashed, never stored plain.</p>' +
                '<button class="logingithub" type="button" onclick="location.href=\'login.html\'"><span class="loging">◆</span> Continue with GitHub</button><button class="logingoogle" type="button" onclick="location.href=\'login.html\'"><span class="loging">G</span> Continue with Google</button><button class="loginemail" type="button" onclick="document.getElementById(\'suEmail\').focus()"><span class="loging">✉</span> Continue with Email</button>' +
                '<p class="hint">Already have an account? <a href="login.html">Sign in</a></p></section></div></div>';
            document.getElementById('signupAdult').onclick = function () { type = 'adult'; draw(); };
            document.getElementById('signupKids').onclick = function () { type = 'kids'; draw(); };
            document.getElementById('signupForm').onsubmit = function (e) {
                e.preventDefault();
                var status = function (msg) {
                    var el = document.getElementById('signupStatus');
                    if (el)
                        el.textContent = msg;
                };
                var name = C.cleanText(document.getElementById('suName').value, 40);
                var kidEl = document.getElementById('suKidName');
                var kidName = kidEl ? C.cleanText(kidEl.value, 40) : '';
                var email = document.getElementById('suEmail').value.trim().toLowerCase();
                var password = document.getElementById('suPassword').value;
                var confirm = document.getElementById('suConfirm').value;
                var pinEl = document.getElementById('suPin');
                var pin = pinEl ? pinEl.value.trim() : '';
                if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) {
                    status(kids ? 'Add parent name + a real parent email.' : 'Add your name + a real email.');
                    return;
                }
                if (kids && !kidName) {
                    status('Add the kid display name.');
                    return;
                }
                if (password.length < 8) {
                    status('Password needs 8+ characters.');
                    return;
                }
                if (password !== confirm) {
                    status('Passwords do not match.');
                    return;
                }
                if (kids && !/^\d{4,8}$/.test(pin)) {
                    status('Parent PIN needs 4–8 digits.');
                    return;
                }
                if (!document.getElementById('suAgree').checked) {
                    status(kids ? 'Please confirm you are the parent or guardian.' : 'Please confirm you are 18 or older.');
                    return;
                }
                var finish = function (user, token, source) {
                    if (kids) {
                        db.kids.profile.name = kidName;
                        db.kids.profile.isPrivate = true;
                        db.parental.pinHash = C.hashPin(pin);
                        db.mode = 'kids';
                        db.kidsStartedAt = Date.now();
                    }
                    else {
                        db.mode = 'adult';
                    }
                    saveSession({ token: token, user: user, source: source });
                    save();
                    chrome();
                    renderSignup();
                    toast(kids ? 'Kids Safe account created. Welcome, ' + kidName + '!'
                        : 'Account created. Welcome, ' + user.name + '!');
                };
                if (backend) {
                    status('Creating account on backend…');
                    authApi('/api/auth/register', { name: name, email: email, password: password,
                        accountType: type, kidName: kidName, parentPin: pin })
                        .then(function (j) { finish(j.user, j.token, 'backend'); })
                        .catch(function (err) { status(err.message); });
                    return;
                }
                var accounts = localAccounts();
                if (accounts.some(function (a) { return a.email === email; })) {
                    status('That email already has a device-local account. Sign in instead.');
                    return;
                }
                var salt = Math.random().toString(16).slice(2) + Date.now().toString(16);
                hashLocal(password, salt).then(function (hash) {
                    var handle = '@' + (name.toLowerCase().replace(/[^a-z0-9_]+/g, '') || 'rowdy');
                    accounts.push({ name: name, email: email, handle: handle, salt: salt, hash: hash,
                        providers: ['email'], createdAt: Date.now(), accountType: type, kidName: kidName });
                    saveLocalAccounts(accounts);
                    finish({ id: 'local_' + email, name: name, email: email, handle: handle,
                        providers: ['email'], accountType: type, kidName: kidName }, 'local-' + salt, 'device');
                });
            };
        }
        draw();
    }
    // Returning from Google/GitHub: backend redirects back with #rowdyToken=…
    function handleOAuthReturn() {
        var m = location.hash.match(/rowdyToken=([A-Za-z0-9]+)/);
        if (!m || !apiUrl())
            return;
        var token = m[1];
        history.replaceState(null, '', location.pathname + location.search);
        authApi('/api/auth/me', undefined, token).then(function (j) {
            saveSession({ token: token, user: j.user, source: 'backend' });
            chrome();
            render();
            toast('Signed in as ' + j.user.name + ' ✓');
        }).catch(function () { toast('OAuth sign-in could not be verified with the backend.'); });
    }
    /* ---------- languages + backend connection (visible parts) ---------- */
    var LANGUAGES = [
        ['TypeScript', 'Website (this site)', 'website/ts/core.ts + app.ts, compiled to website/js/', 'Live — you are using it now'],
        ['Python', 'Backend API option (Instagram-style)', 'backend-python/server.py — same routes + Kids Safe rules', 'Runs locally; connect below'],
        ['JavaScript / Node', 'Expo app + Node backend', 'App.js + backend/server.js', 'Live/local today'],
        ['Kotlin', 'Android app layer', 'languages/kotlin/ — feed ViewModel, Kids Safety, API client', 'Source for Android Studio'],
        ['Swift', 'iOS app layer', 'languages/swift/ — feed ViewModel, Kids Safety, API client', 'Source for Xcode'],
        ['Scala + Java', 'Timeline service (X-style)', 'languages/scala-java/', 'Source; needs JVM host'],
        ['C++', 'Feed ranking hot path', 'languages/cpp/ranking.cpp', 'Compiled + tested'],
        ['PHP / Hack', 'Web tier service (Meta-style)', 'languages/php-hack/', 'Source; needs PHP/HHVM host'],
        ['GraphQL', 'API schema (Meta-style)', 'languages/graphql/', 'Source; needs GraphQL server'],
        ['Python + Django', 'Instagram-style backend app', 'languages/python-django/', 'Logic tested; needs Django host']
    ];
    function apiUrl() {
        try {
            return localStorage.getItem('rowdyApiUrl') || '';
        }
        catch (e) {
            return '';
        }
    }
    function syncPostToBackend(post) {
        var base = apiUrl();
        if (!base)
            return;
        fetch(base.replace(/\/$/, '') + '/api/posts', { method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: post.id, mode: post.mode, author: post.author, text: post.text }) })
            .then(function (r) { if (!r.ok)
            toast('Saved on device; backend said ' + r.status + '.'); })
            .catch(function () { toast('Saved on device; backend not reachable.'); });
    }
    function renderLanguages() {
        var saved = apiUrl();
        main.innerHTML = '<h1>Languages</h1><p class="sub">Rowdy Social is not just JavaScript. ' +
            'Every language below has a real part in the project — here is what each one does ' +
            'and whether it is live today. No fake claims.</p>' +
            '<div class="langgrid">' + LANGUAGES.map(function (l) {
            return '<section class="card langcard"><h2>' + esc(l[0]) + '</h2>' +
                '<p><strong>' + esc(l[1]) + '</strong></p><p class="hint">' + esc(l[2]) + '</p>' +
                '<p class="langstatus">' + esc(l[3]) + '</p></section>';
        }).join('') + '</div>' +
            '<section class="card"><h2>Connect a backend (Node or Python)</h2>' +
            '<p class="sub">Run <code>npm run backend</code> (Node, port 8796) or ' +
            '<code>npm run backend:python</code> (Python, port 8798), paste its address, ' +
            'and posts, likes, comments, stories, messages, typing and presence go real-time (WebSocket). Kids Safe rules are enforced ' +
            'on the server too. Without a backend, everything stays on this device.</p>' +
            '<form id="apiForm" class="formgrid"><label>Backend address' +
            '<input id="apiUrlInput" placeholder="http://localhost:8798" value="' + esc(saved) + '"></label>' +
            '<div class="composerrow"><button class="btn" type="submit">Save + check</button>' +
            '<button class="btn ghost" type="button" id="apiClear">Disconnect</button></div>' +
            '<p class="hint" id="apiStatus">' + (saved
            ? 'Connected address saved: ' + esc(saved)
            : 'Not connected — device-only mode.') + '</p></form></section>';
        var form = document.getElementById('apiForm');
        form.onsubmit = function (e) {
            e.preventDefault();
            var url = document.getElementById('apiUrlInput').value.trim().replace(/\/$/, '');
            var status = document.getElementById('apiStatus');
            if (!url) {
                status.textContent = 'Paste a backend address first.';
                return;
            }
            status.textContent = 'Checking ' + url + '/health …';
            fetch(url + '/health').then(function (r) { return r.json(); })
                .then(function (j) {
                if (j.app !== 'rowdy-social') {
                    status.textContent = 'That server is not Rowdy Social.';
                    return;
                }
                try {
                    localStorage.setItem('rowdyApiUrl', url);
                }
                catch (err) { /* ignore */ }
                status.textContent = 'Connected ✓ ' + (j.backend || 'node') + ' backend at ' + url +
                    '. New posts will sync there.';
                toast('Backend connected — real-time live.');
                connectRealtime();
            })
                .catch(function () {
                status.textContent = 'Could not reach ' + url + ' — is the backend running? Nothing was saved.';
            });
        };
        document.getElementById('apiClear').onclick = function () {
            try {
                localStorage.removeItem('rowdyApiUrl');
            }
            catch (err) { /* ignore */ }
            if (liveSocket) {
                liveSocket.onclose = null;
                liveSocket.close();
                liveSocket = null;
            }
            renderLanguages();
            setLiveStatus('○ Device-only — connect a backend for real-time', false);
            toast('Backend disconnected. Device-only mode.');
        };
    }
    /* ---------- real-time (WebSocket to Node/Python backend) ----------
       Live posts, likes, reposts, comments, stories, messages, typing
       and presence. Mode-scoped on the server: Kids Safe clients never
       receive Adult events. No backend connected = device-only, as before. */
    var liveSocket = null;
    var liveOnline = [];
    var liveRetry = 0;
    function syncAction(path, body) {
        var base = apiUrl();
        if (!base)
            return;
        fetch(base.replace(/\/$/, '') + path, { method: 'POST',
            headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
            .catch(function () { });
    }
    function sendRealtime(obj) {
        if (liveSocket && liveSocket.readyState === 1) {
            liveSocket.send(JSON.stringify(obj));
            return true;
        }
        return false;
    }
    function setLiveStatus(text, live) {
        liveStatusText = text;
        liveIsOn = live;
        var el = document.getElementById('liveStatus');
        if (el) {
            el.textContent = text;
            el.className = 'livebox' + (live ? ' on' : '');
        }
    }
    function updatePresenceLine() {
        var el = document.getElementById('presenceLine');
        if (!el)
            return;
        el.textContent = liveOnline.length
            ? '● Online now: ' + liveOnline.join(', ')
            : (apiUrl() ? '○ Nobody else online yet.' : '');
    }
    function mergeLivePost(post) {
        if (!post || post.mode !== db.mode)
            return false;
        if (me().posts.some(function (x) { return x.id === post.id; }))
            return false;
        post.reposts = post.reposts || [];
        post.comments = post.comments || [];
        post.likes = post.likes || [];
        post.sample = false;
        me().posts.unshift(post);
        return true;
    }
    function applyRealtime(m) {
        if (!m || (m.mode && m.mode !== db.mode))
            return;
        var changed = false;
        if (m.type === 'hello' || m.type === 'presence') {
            liveOnline = m.online || [];
            updatePresenceLine();
            setLiveStatus('● Live real-time · ' + liveOnline.length + ' online', true);
            return;
        }
        if (m.type === 'typing') {
            var tl = document.getElementById('typingLine');
            if (tl)
                tl.textContent = m.typing ? m.from + ' is typing…' : '';
            return;
        }
        if (m.type === 'post.created')
            changed = mergeLivePost(m.post);
        else if (m.type === 'post.like' || m.type === 'post.repost') {
            var p = me().posts.filter(function (x) { return x.id === m.postId; })[0];
            if (p) {
                var arr = m.type === 'post.like' ? p.likes : (p.reposts = p.reposts || []);
                var on = m.type === 'post.like' ? m.liked : m.reposted;
                var i = arr.indexOf(m.handle);
                if (on && i === -1)
                    arr.push(m.handle);
                if (!on && i !== -1)
                    arr.splice(i, 1);
                changed = true;
            }
        }
        else if (m.type === 'post.comment') {
            var pc = me().posts.filter(function (x) { return x.id === m.postId; })[0];
            if (pc && !pc.comments.some(function (c) { return c.id === m.comment.id; })) {
                pc.comments.push(m.comment);
                changed = true;
            }
        }
        else if (m.type === 'story.created' && m.story) {
            if (!me().stories.some(function (x) { return x.id === m.story.id; })) {
                me().stories.unshift({ id: m.story.id, author: m.story.author, text: m.story.text,
                    color: '#f97316', createdAt: m.story.createdAt, sample: false });
                changed = true;
            }
        }
        else if (m.type === 'message.created' && m.message) {
            var msg = m.message;
            var mine = String(msg.from).toLowerCase() === me().profile.handle.toLowerCase();
            var other = mine ? msg.to : msg.from;
            var thread = me().threads.filter(function (t) {
                return t.to.toLowerCase() === String(other).toLowerCase();
            })[0];
            if (!thread) {
                thread = { id: C.makeId('thread'), to: other, messages: [] };
                me().threads.unshift(thread);
            }
            if (!thread.messages.some(function (x) { return x.id === msg.id; })) {
                thread.messages.push({ from: mine ? 'me' : msg.from, text: msg.text,
                    createdAt: msg.createdAt, id: msg.id });
                changed = true;
                if (!mine)
                    toast('New message from ' + msg.from);
            }
        }
        if (changed) {
            save();
            render();
        }
    }
    function syncFromBackend() {
        var base = apiUrl();
        if (!base)
            return;
        fetch(base.replace(/\/$/, '') + '/api/feed?mode=' + db.mode)
            .then(function (r) { return r.json(); })
            .then(function (j) {
            var changed = false;
            (j.posts || []).slice().reverse().forEach(function (post) {
                if (mergeLivePost(post))
                    changed = true;
            });
            if (changed) {
                save();
                render();
            }
        }).catch(function () { });
    }
    function connectRealtime() {
        var base = apiUrl();
        if (!base) {
            setLiveStatus('○ Device-only — connect a backend for real-time', false);
            return;
        }
        var wsUrl = base.replace(/\/$/, '').replace(/^http/, 'ws') +
            '/ws?mode=' + db.mode + '&handle=' + encodeURIComponent(me().profile.handle);
        try {
            liveSocket = new WebSocket(wsUrl);
        }
        catch (e) {
            return;
        }
        liveSocket.onopen = function () {
            liveRetry = 0;
            setLiveStatus('● Live real-time connected', true);
            syncFromBackend();
        };
        liveSocket.onmessage = function (e) {
            try {
                applyRealtime(JSON.parse(e.data));
            }
            catch (err) { /* ignore */ }
        };
        liveSocket.onclose = function () {
            setLiveStatus('○ Real-time disconnected — reconnecting…', false);
            liveOnline = [];
            updatePresenceLine();
            liveRetry = Math.min(liveRetry + 1, 6);
            setTimeout(connectRealtime, 1000 * liveRetry);
        };
        liveSocket.onerror = function () { try {
            liveSocket.close();
        }
        catch (e) { /* ignore */ } };
    }
    function renderStatic() { }
    function render() {
        chrome();
        if (!main)
            return;
        if (page === 'home')
            renderHome();
        else if (page === 'explore')
            renderExplore();
        else if (page === 'search')
            renderSearch();
        else if (page === 'reels')
            renderReels();
        else if (page === 'create')
            renderCreate();
        else if (page === 'profile')
            renderProfile();
        else if (page === 'messages')
            renderMessages();
        else if (page === 'activity')
            renderActivity();
        else if (page === 'safety')
            renderSafety();
        else if (page === 'languages')
            renderLanguages();
        else if (page === 'login')
            renderLogin();
        else if (page === 'signup')
            renderSignup();
        else
            renderStatic();
    }
    render();
    handleOAuthReturn();
    connectRealtime();
})();
