/* Rowdy Social — Expo app (iPhone + Android). Original code.
   Kids Safe + Adult modes, feed, stories, reels, create, profile, messages.
   Data saves on the device (AsyncStorage). Sample posts are labelled SAMPLE
   and are not real users. Real accounts need the backend connected. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet,
  SafeAreaView, Alert, FlatList, Dimensions, Linking, Animated,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useVideoPlayer, VideoView } from 'expo-video';
import core from './shared/core.js';

const C = core;
const KEY = 'rowdySocial.v1';
const { height: SCREEN_H } = Dimensions.get('window');

function samples(mode) {
  const now = Date.now();
  if (mode === 'kids') return {
    profile: { name: 'My Kid Profile', handle: '@mykid', bio: 'Kids Safe. Private by default.', color: '#16a34a', isPrivate: true },
    following: [], saved: [],
    posts: [{ id: 'sample_k1', mode, author: 'Rowdy Team (sample)', text: 'Welcome to Kids Safe! Post a drawing or a kind word. #kindness', photo: null, tags: ['#kindness'], likes: [], comments: [], createdAt: now - 3600e3, sample: true, art: ['#16a34a', 'Kids Safe'] }],
    stories: [{ id: 'sample_ks1', author: 'Rowdy Team (sample)', text: 'Be kind today!', color: '#16a34a', createdAt: now, sample: true }],
    reels: [{ id: 'sample_kr1', author: 'Rowdy Team (sample)', caption: 'Sample reel: mountain sunrise', color: '#0ea5e9', likes: [], comments: [], sample: true, createdAt: now }],
    threads: [],
  };
  return {
    profile: { name: 'My Profile', handle: '@me', bio: 'Rowdy Social — photos + short posts.', color: '#f97316', isPrivate: false },
    following: [], saved: [],
    posts: [
      { id: 'sample_a1', mode, author: 'Rowdy Team (sample)', text: 'Welcome to Rowdy Social: photo posts + short text posts, one feed. #rowdy', photo: null, tags: ['#rowdy'], likes: [], comments: [], createdAt: now - 3600e3, sample: true, art: ['#f97316', 'Rowdy Social'] },
      { id: 'sample_a2', mode, author: 'Rowdy Team (sample)', text: 'Text-only posts work too. 500 characters, hashtags, likes, comments. #buildinpublic', photo: null, tags: ['#buildinpublic'], likes: [], comments: [], createdAt: now - 7200e3, sample: true, art: null },
    ],
    stories: [{ id: 'sample_as1', author: 'Rowdy Team (sample)', text: 'New here? Tap Create!', color: '#f97316', createdAt: now, sample: true }],
    reels: [
      { id: 'sample_ar1', author: 'Rowdy Team (sample)', caption: 'Sample reel: sunset drive #reels', color: '#7c3aed', likes: [], comments: [], sample: true, createdAt: now },
      { id: 'sample_ar2', author: 'Rowdy Team (sample)', caption: 'Sample reel: city lights', color: '#0ea5e9', likes: [], comments: [], sample: true, createdAt: now - 3600e3 },
    ],
    threads: [],
  };
}
function freshDb() {
  return { mode: 'adult', adult: samples('adult'), kids: samples('kids'),
    parental: { pinHash: null, approvedContacts: [], commentsOn: true, screenMinutes: 0 } };
}


/* Ji-supplied animated background video (login + signup):
   assets/login-bg.mp4, muted autoplay loop. */
function ParkScene() {
  const player = useVideoPlayer(require('./assets/login-bg.mp4'), (p) => {
    p.loop = true; p.muted = true; p.play();
  });
  return (<View pointerEvents="none" style={s.parkScene}>
    <VideoView player={player} style={s.authBgVideo} contentFit="cover"
      nativeControls={false} />
    <View style={s.authBgShade} />
  </View>);
}

export default function App() {
  const [db, setDb] = useState(freshDb());
  const [tab, setTab] = useState('home');
  const [draft, setDraft] = useState('');
  const [commentDraft, setCommentDraft] = useState({});
  const [story, setStory] = useState(null);
  const [msgTo, setMsgTo] = useState('');
  const [msgText, setMsgText] = useState('');
  const [feedTab, setFeedTab] = useState('foryou');
  const [apiUrl, setApiUrl] = useState('');
  const [apiDraft, setApiDraft] = useState('');
  const [liveOn, setLiveOn] = useState(false);
  const [online, setOnline] = useState([]);
  const [typingFrom, setTypingFrom] = useState('');
  const socketRef = useRef(null);
  const dbRef = useRef(db); dbRef.current = db;
  const [profileTab, setProfileTab] = useState('posts');
  const [editOpen, setEditOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editHandle, setEditHandle] = useState('');
  const [editBio, setEditBio] = useState('');
  const [session, setSession] = useState(null);
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [signupType, setSignupType] = useState('adult'); // 'adult' | 'kids'
  const [loginType, setLoginType] = useState('adult'); // login screen toggle
  const [kidName, setKidName] = useState('');
  const [parentPin, setParentPin] = useState('');
  const [authConfirm, setAuthConfirm] = useState('');
  const [authAgree, setAuthAgree] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchType, setSearchType] = useState('all');
  const [searchSort, setSearchSort] = useState('top');
  const [searchRemote, setSearchRemote] = useState(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((raw) => { if (raw) setDb(JSON.parse(raw)); }).catch(() => {});
    AsyncStorage.getItem('rowdyApiUrl').then((u) => { if (u) { setApiUrl(u); setApiDraft(u); } }).catch(() => {});
    AsyncStorage.getItem('rowdySession.v1').then((raw) => { if (raw) setSession(JSON.parse(raw)); }).catch(() => {});
  }, []);
  function update(next) {
    setDb(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  }
  const me = db[db.mode];
  const ctx = { mode: db.mode, approvedContacts: db.parental.approvedContacts, commentsOn: db.parental.commentsOn };
  const feed = useMemo(() => {
    let list = C.feedForMode(me.posts, db.mode, '');
    if (feedTab === 'following') list = list.filter((x) => me.following.includes(x.author) || x.author === me.profile.name);
    if (feedTab === 'saved') list = list.filter((x) => (me.saved || []).includes(x.id));
    return list;
  }, [me.posts, me.following, me.saved, me.profile.name, db.mode, feedTab]);

  function mutate(fn) {
    const next = JSON.parse(JSON.stringify(db));
    fn(next, next[next.mode]);
    update(next);
  }

  /* ---------- real-time (WebSocket to Node/Python backend) ----------
     Live posts/likes/comments/stories/messages/typing/presence.
     Server scopes by mode: Kids Safe never receives Adult events. */
  function syncAction(path, body) {
    if (!apiUrl) return;
    fetch(apiUrl.replace(/\/$/, '') + path, { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {});
  }
  function sendRealtime(obj) {
    const ws = socketRef.current;
    if (ws && ws.readyState === 1) { ws.send(JSON.stringify(obj)); return true; }
    return false;
  }
  function applyRealtime(m) {
    const cur = dbRef.current;
    if (!m || (m.mode && m.mode !== cur.mode)) return;
    if (m.type === 'hello' || m.type === 'presence') { setOnline(m.online || []); return; }
    if (m.type === 'typing') { setTypingFrom(m.typing ? m.from : ''); return; }
    const next = JSON.parse(JSON.stringify(cur));
    const mm = next[next.mode];
    let changed = false;
    if (m.type === 'post.created' && m.post && !mm.posts.some((x) => x.id === m.post.id)) {
      mm.posts.unshift({ ...m.post, reposts: m.post.reposts || [], sample: false }); changed = true;
    } else if (m.type === 'post.like' || m.type === 'post.repost') {
      const post = mm.posts.find((x) => x.id === m.postId);
      if (post) {
        const arr = m.type === 'post.like' ? post.likes : (post.reposts = post.reposts || []);
        const on = m.type === 'post.like' ? m.liked : m.reposted;
        const i = arr.indexOf(m.handle);
        if (on && i === -1) arr.push(m.handle);
        if (!on && i !== -1) arr.splice(i, 1);
        changed = true;
      }
    } else if (m.type === 'post.comment') {
      const post = mm.posts.find((x) => x.id === m.postId);
      if (post && !post.comments.some((c) => c.id === m.comment.id)) {
        post.comments.push(m.comment); changed = true;
      }
    } else if (m.type === 'story.created' && m.story &&
               !mm.stories.some((x) => x.id === m.story.id)) {
      mm.stories.unshift({ id: m.story.id, author: m.story.author, text: m.story.text,
        color: '#f97316', createdAt: m.story.createdAt, sample: false }); changed = true;
    } else if (m.type === 'message.created' && m.message) {
      const msg = m.message;
      const mine = String(msg.from).toLowerCase() === mm.profile.handle.toLowerCase();
      const other = mine ? msg.to : msg.from;
      let t = mm.threads.find((x) => x.to.toLowerCase() === String(other).toLowerCase());
      if (!t) { t = { id: C.makeId('thread'), to: other, messages: [] }; mm.threads.unshift(t); }
      if (!t.messages.some((x) => x.id === msg.id)) {
        t.messages.push({ id: msg.id, from: mine ? 'me' : msg.from, text: msg.text, createdAt: msg.createdAt });
        changed = true;
      }
    }
    if (changed) update(next);
  }
  useEffect(() => {
    if (!apiUrl) { setLiveOn(false); setOnline([]); return undefined; }
    let closed = false; let retry;
    const connect = () => {
      const wsUrl = apiUrl.replace(/\/$/, '').replace(/^http/, 'ws') +
        '/ws?mode=' + db.mode + '&handle=' + encodeURIComponent(db[db.mode].profile.handle);
      const ws = new WebSocket(wsUrl);
      socketRef.current = ws;
      ws.onopen = () => setLiveOn(true);
      ws.onmessage = (e) => { try { applyRealtime(JSON.parse(e.data)); } catch (err) {} };
      ws.onclose = () => { setLiveOn(false); if (!closed) retry = setTimeout(connect, 3000); };
      ws.onerror = () => { try { ws.close(); } catch (err) {} };
    };
    connect();
    return () => { closed = true; clearTimeout(retry);
      if (socketRef.current) socketRef.current.close(); };
    // reconnect when backend or mode changes
  }, [apiUrl, db.mode]);
  function connectBackend() {
    const url = apiDraft.trim().replace(/\/$/, '');
    if (!url) { setApiUrl(''); AsyncStorage.removeItem('rowdyApiUrl').catch(() => {}); return; }
    fetch(url + '/health').then((r) => r.json()).then((j) => {
      if (j.app !== 'rowdy-social') { Alert.alert('Backend', 'That server is not Rowdy Social.'); return; }
      setApiUrl(url);
      AsyncStorage.setItem('rowdyApiUrl', url).catch(() => {});
      Alert.alert('Live', 'Real-time connected to ' + (j.backend || 'node') + ' backend.');
    }).catch(() => Alert.alert('Backend', 'Could not reach ' + url + ' — is it running?'));
  }


  /* ---------- search engine ----------
     Ranked search over posts, videos/reels, people, hashtags via the
     shared core (C.searchAll). Kids Safe only searches Kids Safe.
     Backend connected -> /api/search results merge in. */
  useEffect(() => {
    if (!apiUrl || tab !== 'search') { setSearchRemote(null); return undefined; }
    let cancelled = false;
    const t = setTimeout(() => {
      fetch(apiUrl.replace(/\/$/, '') + '/api/search?mode=' + db.mode +
        '&q=' + encodeURIComponent(searchQuery) + '&type=' + searchType +
        '&sort=' + searchSort)
        .then((r) => r.json())
        .then((j) => { if (!cancelled) setSearchRemote(j); })
        .catch(() => { if (!cancelled) setSearchRemote(null); });
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [apiUrl, tab, db.mode, searchQuery, searchType, searchSort]);

  /* ---------- accounts: email + Google + GitHub ----------
     Backend connected -> account on the Node/Python backend (hashed
     password, session token). No backend -> device-local email account
     in AsyncStorage (salted iterated hash, never plain password).
     Google/GitHub are real OAuth on the backend, setup-needed until
     Ji adds his OAuth client ID/secret to the backend env (docs/AUTH.md).
     Kids Safe uses the adult/parent account. */
  function localHash(password, salt) {
    let h = 2166136261; const text = salt + ':' + password;
    for (let round = 0; round < 10000; round++)
      for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return 'fnv' + (h >>> 0).toString(16);
  }
  function applySession(next) {
    setSession(next);
    if (next) AsyncStorage.setItem('rowdySession.v1', JSON.stringify(next)).catch(() => {});
    else AsyncStorage.removeItem('rowdySession.v1').catch(() => {});
    if (next) mutate((d) => {
      d.adult.profile.name = next.user.name;
      if (next.user.handle) d.adult.profile.handle = next.user.handle;
    });
  }
  async function authRequest(path, body, token) {
    const res = await fetch(apiUrl.replace(/\/$/, '') + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: body ? JSON.stringify(body) : undefined });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || 'Backend said ' + res.status);
    return json;
  }
  async function emailAuth(register) {
    const name = authName.trim();
    const email = authEmail.trim().toLowerCase();
    const kids = register && signupType === 'kids';
    if (register && !name) { Alert.alert('Account', kids ? 'Add parent name.' : 'Add your name.'); return; }
    if (kids && !kidName.trim()) { Alert.alert('Account', 'Add the kid display name.'); return; }
    if (register && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) { Alert.alert('Account', 'That email does not look right.'); return; }
    if (!register && !email) { Alert.alert('Account', 'Add your username or email.'); return; }
    if (authPassword.length < 8) { Alert.alert('Account', 'Password needs 8+ characters.'); return; }
    if (register && authPassword !== authConfirm) { Alert.alert('Account', 'Passwords do not match.'); return; }
    if (kids && !/^\d{4,8}$/.test(parentPin.trim())) { Alert.alert('Account', 'Parent PIN needs 4-8 digits.'); return; }
    if (register && !authAgree) {
      Alert.alert('Account', kids ? 'Please confirm you are the parent or guardian.'
        : 'Please confirm you are 18 or older.'); return;
    }
    const finishSignup = (user) => {
      if (!register) {
        mutate((d) => { d.mode = (user && user.accountType === 'kids') || loginType === 'kids' ? 'kids' : 'adult'; });
        setTab('home'); return;
      }
      mutate((d) => {
        if (kids) {
          d.kids.profile.name = kidName.trim();
          d.kids.profile.isPrivate = true;
          d.parental.pinHash = C.hashPin(parentPin.trim());
          d.mode = 'kids';
        } else d.mode = 'adult';
      });
      setTab('home');
    };
    try {
      if (apiUrl) {
        const j = await authRequest(register ? '/api/auth/register' : '/api/auth/login',
          register ? { name, email, password: authPassword, accountType: signupType,
            kidName: kids ? kidName.trim() : '', parentPin: kids ? parentPin.trim() : '' }
            : { email, identifier: email, password: authPassword });
        applySession({ token: j.token, user: j.user, source: 'backend' });
        finishSignup(j.user);
        Alert.alert('Signed in', 'Welcome, ' + j.user.name + ' (backend account).');
        return;
      }
      const raw = await AsyncStorage.getItem('rowdyAccounts.v1');
      const accounts = raw ? JSON.parse(raw) : [];
      if (register) {
        if (accounts.some((a) => a.email === email)) {
          Alert.alert('Account', 'That email already has a device-local account. Sign in instead.'); return;
        }
        const salt = Math.random().toString(16).slice(2) + Date.now().toString(16);
        const handle = '@' + (name.toLowerCase().replace(/[^a-z0-9_]+/g, '') || 'rowdy');
        accounts.push({ name, email, handle, salt,
          hash: localHash(authPassword, salt), providers: ['email'], createdAt: Date.now(),
          accountType: signupType, kidName: kids ? kidName.trim() : '' });
        await AsyncStorage.setItem('rowdyAccounts.v1', JSON.stringify(accounts));
        applySession({ token: 'local-' + salt, source: 'device',
          user: { id: 'local_' + email, name, email, handle, providers: ['email'],
            accountType: signupType, kidName: kids ? kidName.trim() : '' } });
        finishSignup(null);
        Alert.alert('Account created', (kids ? 'Kids Safe' : 'Adult') +
          ' device-local account. Connect a backend for backend accounts + Google/GitHub.');
      } else {
        const account = accounts.find((a) => a.email === email ||
          String(a.handle || '').toLowerCase() === email ||
          String(a.handle || '').toLowerCase() === '@' + email ||
          String(a.name || '').toLowerCase() === email);
        if (!account) { Alert.alert('Account', 'No device-local account for that username/email. Register first.'); return; }
        if (localHash(authPassword, account.salt) !== account.hash) {
          Alert.alert('Account', 'Username/email or password is wrong.'); return;
        }
        applySession({ token: 'local-' + account.salt, source: 'device',
          user: { id: 'local_' + email, name: account.name, email,
            handle: account.handle, providers: account.providers } });
        Alert.alert('Signed in', 'Welcome back, ' + account.name + '!');
      }
    } catch (e) { Alert.alert('Account', e.message); }
  }
  async function oauth(provider) {
    const label = provider === 'google' ? 'Google' : 'GitHub';
    if (!apiUrl) {
      Alert.alert(label + ' sign-in', 'Setup-needed: connect the Node/Python backend below, ' +
        'then add your ' + label + ' OAuth client ID/secret to its env (docs/AUTH.md). ' +
        'Email sign-in works now.');
      return;
    }
    try {
      const j = await authRequest('/api/auth/providers');
      const info = j.providers[provider];
      if (!info || info.setupNeeded) {
        Alert.alert(label + ' sign-in', 'Setup-needed on your backend: set ' +
          (info ? info.env.join(' + ') : 'the OAuth env vars') + ' and use callback ' +
          apiUrl + (info ? info.callbackPath : '') + ' in your ' + label + ' OAuth app.');
        return;
      }
      Linking.openURL(apiUrl.replace(/\/$/, '') + '/api/auth/' + provider);
    } catch (e) { Alert.alert(label + ' sign-in', e.message); }
  }
  function signOut() {
    if (session && session.source === 'backend' && apiUrl)
      authRequest('/api/auth/logout', {}, session.token).catch(() => {});
    applySession(null);
    Alert.alert('Signed out', 'You are signed out on this device.');
  }

  function setMode(nextMode) {
    if (nextMode === db.mode) return;
    if (db.mode === 'kids' && nextMode === 'adult' && db.parental.pinHash) {
      Alert.prompt('Parent PIN', 'Enter the parent PIN to leave Kids Safe', (pin) => {
        if (C.checkPin(pin || '', db.parental.pinHash)) mutate((d) => { d.mode = 'adult'; });
        else Alert.alert('Wrong PIN', 'Still in Kids Safe.');
      }, 'secure-text');
      return;
    }
    mutate((d) => { d.mode = nextMode; });
  }
  function post() {
    const r = C.newPost(db.mode, me.profile.name, draft, null);
    if (!r.ok) { Alert.alert('Cannot post', r.reason); return; }
    mutate((d, m) => { m.posts.unshift(r.post); });
    syncAction('/api/posts', { id: r.post.id, mode: db.mode, author: me.profile.name, text: r.post.text });
    setDraft(''); setTab('home');
  }
  function addStory() {
    Alert.prompt('Your story', 'Story text', (text) => {
      if (!text) return;
      if (db.mode === 'kids' && C.containsBlocked(text).length) { Alert.alert('Kids Safe', 'Some words are blocked.'); return; }
      const story = { id: C.makeId('story'), author: me.profile.name,
        text: C.cleanText(text, C.MAX_STORY_CHARS), color: me.profile.color, createdAt: Date.now(), sample: false };
      mutate((d, m) => m.stories.unshift(story));
      syncAction('/api/stories', { id: story.id, mode: db.mode, author: story.author, text: story.text });
    });
  }
  function sendMessage() {
    const gate = C.canDM(ctx, msgTo);
    if (!gate.ok) { Alert.alert('Messages', gate.reason); return; }
    if (!C.cleanText(msgText)) return;
    if (db.mode === 'kids' && C.containsBlocked(msgText).length) { Alert.alert('Kids Safe', 'Some words are blocked.'); return; }
    const msgId = C.makeId('msg');
    const cleanMsg = C.cleanText(msgText, 500);
    mutate((d, m) => {
      let t = m.threads.find((x) => x.to.toLowerCase() === msgTo.toLowerCase());
      if (!t) { t = { id: C.makeId('thread'), to: msgTo, messages: [] }; m.threads.unshift(t); }
      t.messages.push({ id: msgId, from: 'me', text: cleanMsg, createdAt: Date.now() });
    });
    if (!sendRealtime({ type: 'message.send', id: msgId, to: msgTo, text: cleanMsg }))
      syncAction('/api/messages', { id: msgId, mode: db.mode, from: me.profile.handle, to: msgTo, text: cleanMsg });
    sendRealtime({ type: 'typing', to: msgTo, typing: false });
    setMsgText('');
    if (!apiUrl) Alert.alert('Saved', 'Message saved on this device. Connect a backend in Profile for real-time.');
  }

  function PostCard({ p }) {
    const liked = p.likes.includes(me.profile.handle);
    const following = me.following.includes(p.author);
    return (
      <View style={s.card}>
        <View style={s.row}>
          <View style={[s.avatar, { backgroundColor: p.sample ? '#64748b' : me.profile.color }]}>
            <Text style={s.avatarText}>{p.author.charAt(0)}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={s.bold}>{p.author}{p.sample ? '  · SAMPLE' : ''}</Text>
            <Text style={s.muted}>{db.mode === 'kids' ? 'Kids Safe' : 'Adult'} post</Text>
          </View>
          {p.author !== me.profile.name && (
            <TouchableOpacity style={s.smallBtn} onPress={() => {
              if (following) mutate((d, m) => { m.following = m.following.filter((a) => a !== p.author); });
              else {
                const gate = C.canFollow(ctx, p.author);
                if (!gate.ok) Alert.alert('Follow', gate.reason);
                else mutate((d, m) => m.following.push(p.author));
              }
            }}><Text style={s.smallBtnText}>{following ? 'Following' : 'Follow'}</Text></TouchableOpacity>)}
        </View>
        {p.art ? <View style={[s.art, { backgroundColor: p.art[0] }]}><Text style={s.artText}>{p.art[1]}</Text>
          <Text style={s.artSub}>SAMPLE PHOTO</Text></View> : null}
        <Text style={s.postText}>{p.text}</Text>
        <View style={s.row}>
          <TouchableOpacity onPress={() => { mutate((d, m) => {
            const target = m.posts.find((x) => x.id === p.id); C.toggleLike(target, m.profile.handle);
          }); syncAction('/api/posts/' + p.id + '/like', { handle: me.profile.handle }); }}><Text style={[s.act, liked && s.liked]}>♥ {p.likes.length}</Text></TouchableOpacity>
          <Text style={s.act}>💬 {p.comments.length}</Text>
          <TouchableOpacity onPress={() => { mutate((d, m) => {
            const target = m.posts.find((x) => x.id === p.id); C.toggleRepost(target, m.profile.handle);
          }); syncAction('/api/posts/' + p.id + '/repost', { handle: me.profile.handle }); }}><Text style={[s.act, (p.reposts || []).includes(me.profile.handle) && s.liked]}>🔁 {(p.reposts || []).length}</Text></TouchableOpacity>
        </View>
        {p.comments.map((c) => <Text key={c.id} style={s.comment}><Text style={s.bold}>{c.author}</Text> {c.text}</Text>)}
        <View style={s.row}>
          <TextInput style={[s.input, { flex: 1 }]} placeholder="Add a kind comment…"
            value={commentDraft[p.id] || ''}
            onChangeText={(t) => setCommentDraft({ ...commentDraft, [p.id]: t })} />
          <TouchableOpacity style={s.smallBtn} onPress={() => {
            const gate = C.canComment(ctx);
            if (!gate.ok) { Alert.alert('Comments', gate.reason); return; }
            const check = C.validateComment(db.mode, commentDraft[p.id] || '');
            if (!check.ok) { Alert.alert('Comment', check.reason); return; }
            const commentText = commentDraft[p.id];
            mutate((d, m) => {
              const target = m.posts.find((x) => x.id === p.id);
              C.addComment(target, d.mode, m.profile.name, commentText);
            });
            syncAction('/api/posts/' + p.id + '/comments', { author: me.profile.name, text: commentText });
            setCommentDraft({ ...commentDraft, [p.id]: '' });
          }}><Text style={s.smallBtnText}>Post</Text></TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <SafeAreaView style={s.root}>
      <View style={s.header}>
        {tab === 'profile' ? (
          <TouchableOpacity style={s.logoTap} accessibilityRole="button"
            accessibilityLabel="Account" onPress={() => setTab('login')}>
            <Text style={s.nickname}>{me.profile.handle.replace('@', '')} ⌄</Text>
          </TouchableOpacity>
        ) : (
          <>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Camera — create post"
              onPress={() => setTab('create')}><Text style={s.headerIcon}>📷</Text></TouchableOpacity>
            <TouchableOpacity style={s.logoTap} accessibilityRole="button"
              accessibilityLabel="Rowdy Social — home" onPress={() => setTab('home')}>
              <Text style={s.logo}>Rowdy Social</Text>
            </TouchableOpacity>
          </>
        )}
        {tab === 'profile' ? (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Profile menu"
            onPress={() => setMenuOpen(!menuOpen)}>
            <Text style={s.headerIcon}>☰</Text>
            {me.posts.some((x) => !x.sample && (x.likes.length || x.comments.length)) &&
              <View style={s.redDot} />}
          </TouchableOpacity>
        ) : (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Messages"
            onPress={() => setTab('messages')}><Text style={s.headerIcon}>➤</Text></TouchableOpacity>
        )}
      </View>
      {tab === 'profile' && menuOpen && (
        <View style={s.profileMenu}>
          {[['activity', '♡ Activity'], ['messages', '➤ Messages'], ['reels', '▶ Reels'],
            ['login', 'Login — email, Google, GitHub'], ['signup', 'Create account']].map(([key, label]) => (
            <TouchableOpacity key={key} onPress={() => { setMenuOpen(false); setTab(key); }}>
              <Text style={s.menuRow}>{label}</Text></TouchableOpacity>
          ))}
        </View>
      )}
      <View style={s.modeRow}>
        <TouchableOpacity style={[s.modeBtn, db.mode === 'adult' && s.modeOn]} onPress={() => setMode('adult')}>
          <Text style={[s.modeText, db.mode === 'adult' && s.modeTextOn]}>Adult</Text></TouchableOpacity>
        <TouchableOpacity style={[s.modeBtn, db.mode === 'kids' && s.kidsOn]} onPress={() => setMode('kids')}>
          <Text style={[s.modeText, db.mode === 'kids' && s.modeTextOn]}>Kids Safe</Text></TouchableOpacity>
      </View>
      <Text style={[s.muted, { paddingHorizontal: 16, color: liveOn ? '#4ade80' : '#a8a29e' }]}>
        {liveOn ? '● Live real-time · ' + online.length + ' online'
          : apiUrl ? '○ Real-time reconnecting…' : '○ Device-only — connect a backend in Profile for real-time'}
      </Text>

      {tab === 'home' && (
        <ScrollView contentContainerStyle={s.page}>
          <View style={s.feedTabs}>
            {[['foryou', 'For you'], ['following', 'Following'], ['saved', 'Saved']].map(([key, label]) => (
              <TouchableOpacity key={key} onPress={() => setFeedTab(key)} style={[s.feedTab, feedTab === key && s.feedTabOn]}>
                <Text style={[s.feedTabText, feedTab === key && s.feedTabTextOn]}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 12 }}>
            <TouchableOpacity style={s.story} onPress={addStory}>
              <View style={[s.ring, { backgroundColor: '#1f1f2a' }]}><Text style={s.ringText}>＋</Text></View>
              <Text style={s.storyLabel}>Your story</Text></TouchableOpacity>
            {me.stories.map((st) => (
              <TouchableOpacity key={st.id} style={s.story} onPress={() => setStory(st)}>
                <View style={[s.ring, { backgroundColor: st.color }]}>
                  <Text style={s.ringText}>{st.author.charAt(0)}</Text></View>
                <Text style={s.storyLabel}>{st.sample ? 'Sample' : st.author}</Text></TouchableOpacity>
            ))}
          </ScrollView>
          {feed.length ? feed.map((p) => <PostCard key={p.id} p={p} />) : <Text style={s.muted}>{feedTab === 'saved' ? 'No saved posts yet — tap Save on a post.' : 'Follow someone and their posts show here.'}</Text>}
        </ScrollView>
      )}

      {tab === 'search' && (() => {
        const local = C.searchAll({ mode: db.mode, posts: me.posts,
          reels: me.reels.map((r) => ({ ...r, mode: db.mode, caption: r.caption })),
          profile: me.profile, following: me.following },
          searchQuery, { type: searchType, sort: searchSort, limit: 50 });
        const remote = searchRemote && searchRemote.query === searchQuery.trim()
          ? searchRemote : null;
        const mergeById = (a, b) => {
          const seen = {};
          return a.concat(b || []).filter((x) => x && !seen[x.id] && (seen[x.id] = true));
        };
        const foundPosts = mergeById(local.posts, remote && remote.posts);
        const foundReels = mergeById(local.reels, remote && remote.reels);
        const foundPeople = local.people.concat(((remote && remote.people) || [])
          .filter((rp) => !local.people.some((x) => x.name.toLowerCase() === String(rp.name).toLowerCase())));
        const foundTags = local.hashtags.concat(((remote && remote.hashtags) || [])
          .filter((rt) => !local.hashtags.some((x) => x.tag === rt.tag)));
        const counts = { all: foundPosts.length + foundReels.length + foundPeople.length + foundTags.length,
          posts: foundPosts.length, videos: foundReels.length, reels: foundReels.length,
          people: foundPeople.length, hashtags: foundTags.length };
        const showPosts = searchType === 'all' || searchType === 'posts';
        const showReels = searchType === 'all' || searchType === 'videos' || searchType === 'reels';
        const showPeople = searchType === 'all' || searchType === 'people';
        const showTags = searchType === 'all' || searchType === 'hashtags';
        return (
          <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
            <Text style={s.h1}>Search</Text>
            <TextInput style={[s.input, s.searchInput]} placeholder="Search posts, videos, people, #hashtags…"
              value={searchQuery} onChangeText={setSearchQuery} autoCapitalize="none"
              returnKeyType="search" accessibilityLabel="Search Rowdy Social" />
            <Text style={s.muted}>{db.mode === 'kids'
              ? 'Kids Safe search: only Kids Safe posts, videos and people.'
              : apiUrl ? 'Searching this device + your connected backend.'
              : 'Searching this device. Connect a backend in Profile to search it too.'}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 10 }}>
              {[['all', 'All'], ['posts', 'Posts'], ['videos', 'Videos'], ['reels', 'Reels'],
                ['people', 'People'], ['hashtags', 'Hashtags']].map(([key, label]) => (
                <TouchableOpacity key={key} onPress={() => setSearchType(key)}
                  style={[s.chip, searchType === key && s.chipOn]}>
                  <Text style={[s.chipText, searchType === key && s.chipTextOn]}>{label} · {counts[key]}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <View style={s.row}>
              <Text style={s.muted}>Sort:</Text>
              {[['top', 'Top'], ['recent', 'Recent'], ['liked', 'Most liked']].map(([key, label]) => (
                <TouchableOpacity key={key} onPress={() => setSearchSort(key)}
                  style={[s.chip, searchSort === key && s.chipOn]}>
                  <Text style={[s.chipText, searchSort === key && s.chipTextOn]}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {!!searchQuery.trim() && counts.all === 0 && (
              <View style={s.card}><Text style={s.bold}>No results for “{searchQuery.trim()}”</Text>
                <Text style={s.muted}>Try a hashtag like #rowdy, a name, or one word.</Text></View>
            )}
            {showTags && foundTags.length > 0 && (
              <View>
                <Text style={s.searchHead}>{searchQuery.trim() ? 'Hashtags' : 'Trending hashtags'}</Text>
                <View style={s.chipWrap}>
                  {foundTags.map((t) => (
                    <TouchableOpacity key={t.tag} style={s.chip} onPress={() => setSearchQuery(t.tag)}>
                      <Text style={s.chipText}>{t.tag} · {t.count}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}
            {showPeople && foundPeople.length > 0 && (
              <View>
                <Text style={s.searchHead}>People</Text>
                {foundPeople.map((person) => (
                  <View key={person.name} style={[s.card, s.row]}>
                    <View style={[s.avatar, { backgroundColor: person.sample ? '#64748b' : me.profile.color }]}>
                      <Text style={s.avatarText}>{person.name.charAt(0)}</Text></View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.bold}>{person.name}{person.sample ? '  · SAMPLE' : ''}</Text>
                      <Text style={s.muted}>{person.handle} · {person.posts} posts · {person.reels} reels</Text>
                    </View>
                    {person.name !== me.profile.name && (
                      <TouchableOpacity style={s.smallBtn} onPress={() => {
                        if (me.following.includes(person.name))
                          mutate((d, m) => { m.following = m.following.filter((a) => a !== person.name); });
                        else {
                          const gate = C.canFollow(ctx, person.name);
                          if (!gate.ok) Alert.alert('Follow', gate.reason);
                          else mutate((d, m) => m.following.push(person.name));
                        }
                      }}><Text style={s.smallBtnText}>{me.following.includes(person.name) ? 'Following' : 'Follow'}</Text></TouchableOpacity>
                    )}
                  </View>
                ))}
              </View>
            )}
            {showReels && foundReels.length > 0 && (
              <View>
                <Text style={s.searchHead}>Videos &amp; Reels</Text>
                <View style={s.grid}>
                  {foundReels.map((r) => {
                    const localReel = me.reels.find((x) => x.id === r.id);
                    return (
                      <TouchableOpacity key={r.id} onPress={() => setTab('reels')}
                        style={[s.gridTile, { backgroundColor: localReel ? localReel.color : '#7c3aed' }]}>
                        <Text style={s.gridPlay}>▶</Text>
                        <Text style={s.gridCaption}>{r.author}{r.sample ? ' · SAMPLE' : ''}</Text>
                        <Text style={s.gridCaption}>{r.caption}</Text>
                        <Text style={s.gridCaption}>♥ {(r.likes || []).length} · 💬 {(r.comments || []).length}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}
            {showPosts && foundPosts.length > 0 && (
              <View>
                <Text style={s.searchHead}>Posts</Text>
                {foundPosts.map((p) => me.posts.some((x) => x.id === p.id)
                  ? <PostCard key={p.id} p={p} />
                  : (
                    <View key={p.id} style={s.card}>
                      <Text style={s.bold}>{p.author}</Text>
                      <Text style={s.muted}>from your backend</Text>
                      <Text style={s.postText}>{p.text}</Text>
                      <Text style={s.muted}>♥ {(p.likes || []).length} · 💬 {(p.comments || []).length}</Text>
                    </View>
                  ))}
              </View>
            )}
          </ScrollView>
        );
      })()}

      {tab === 'reels' && (
        <FlatList data={me.reels} keyExtractor={(r) => r.id} pagingEnabled
          showsVerticalScrollIndicator={false}
          renderItem={({ item: r }) => (
            <View style={[s.reel, { height: SCREEN_H - 190, backgroundColor: r.color }]}>
              <Text style={s.reelPlay}>▶</Text>
              <Text style={s.reelSample}>{r.sample ? 'SAMPLE REEL' : 'YOUR REEL'}</Text>
              <View style={s.reelMeta}>
                <Text style={s.bold}>{r.author}</Text>
                <Text style={s.postText}>{r.caption}</Text>
                <TouchableOpacity onPress={() => mutate((d, m) => {
                  const target = m.reels.find((x) => x.id === r.id); C.toggleLike(target, m.profile.handle);
                })}><Text style={s.act}>♥ {r.likes.length}   💬 {r.comments.length}</Text></TouchableOpacity>
              </View>
            </View>)} />
      )}

      {tab === 'create' && (
        <ScrollView contentContainerStyle={s.page}>
          <Text style={s.h1}>Create post</Text>
          <Text style={s.muted}>Posting to {db.mode === 'kids' ? 'Kids Safe (no links, kind words)' : 'Adult'} feed.
            Photo upload is on the website for now; app photo picker is next.</Text>
          <TextInput style={[s.input, s.textarea]} multiline maxLength={C.MAX_POST_CHARS}
            placeholder="What is happening? #hashtags" value={draft} onChangeText={setDraft} />
          <Text style={s.muted}>{draft.length}/{C.MAX_POST_CHARS}</Text>
          <TouchableOpacity style={s.bigBtn} onPress={post}><Text style={s.bigBtnText}>Post</Text></TouchableOpacity>
          <TouchableOpacity style={[s.bigBtn, s.ghostBtn]} onPress={addStory}>
            <Text style={s.bigBtnText}>Add story</Text></TouchableOpacity>
        </ScrollView>
      )}

      {tab === 'messages' && (
        <ScrollView contentContainerStyle={s.page}>
          <Text style={s.h1}>Messages</Text>
          {db.mode === 'kids' && db.parental.approvedContacts.length === 0 ? (
            <View style={s.card}><Text style={s.bold}>🛡 No stranger messages</Text>
              <Text style={s.muted}>Kids Safe messages stay off until a parent approves contacts
                in Kids + Parents on the website.</Text></View>
          ) : (
            <View>
              <Text style={s.muted}>{db.mode === 'kids'
                ? 'Only parent-approved contacts.'
                : liveOn ? 'Live messages — sent in real time.' : 'Device-only threads until a backend is connected (Profile).'}</Text>
              {!!online.length && <Text style={[s.muted, { color: '#4ade80' }]}>● Online now: {online.join(', ')}</Text>}
              {!!typingFrom && <Text style={[s.muted, { color: '#4ade80' }]}>{typingFrom} is typing…</Text>}
              <TextInput style={s.input} placeholder="Message who?" value={msgTo} onChangeText={setMsgTo} />
              <TextInput style={s.input} placeholder="Write a message…" value={msgText}
                onChangeText={(t) => { setMsgText(t);
                  if (msgTo.trim()) sendRealtime({ type: 'typing', to: msgTo.trim(), typing: t.length > 0 }); }} />
              <TouchableOpacity style={s.bigBtn} onPress={sendMessage}>
                <Text style={s.bigBtnText}>{liveOn ? 'Send live' : 'Send (this device)'}</Text></TouchableOpacity>
              {me.threads.map((t) => (
                <View key={t.id} style={s.card}><Text style={s.bold}>{t.to}</Text>
                  {t.messages.map((m, i) => <Text key={i} style={s.comment}>{m.text}</Text>)}</View>
              ))}
            </View>
          )}
        </ScrollView>
      )}


      {tab === 'login' && (
        <ScrollView contentContainerStyle={s.loginPage} keyboardShouldPersistTaps="handled">
          <ParkScene />
          <View style={s.loginCard}>
            <View style={s.loginLogo}><Text style={s.loginLogoText}>R</Text></View>
            <Text style={s.loginTitle}>Welcome Back</Text>
            <Text style={s.loginSub}>Please enter your Login and your Password</Text>
            <View style={s.signupToggle} accessibilityRole="tablist">
              <TouchableOpacity style={[s.signupToggleBtn, loginType === 'adult' && s.signupAdultOn]}
                onPress={() => setLoginType('adult')} accessibilityRole="tab"
                accessibilityState={{ selected: loginType === 'adult' }}>
                <Text style={s.signupToggleText}>Adult</Text></TouchableOpacity>
              <TouchableOpacity style={[s.signupToggleBtn, loginType === 'kids' && s.signupKidsOn]}
                onPress={() => setLoginType('kids')} accessibilityRole="tab"
                accessibilityState={{ selected: loginType === 'kids' }}>
                <Text style={s.signupToggleText}>Kids Safe</Text></TouchableOpacity>
            </View>
            {loginType === 'kids' && (
              <Text style={s.loginNote}>🛡 Parent sign-in for Kids Safe. Kids do not create
                their own Google/GitHub accounts.</Text>)}
            {session ? (
              <View>
                <Text style={s.loginNote}>Signed in as {session.user.name} ({session.user.handle}).</Text>
                <TouchableOpacity style={s.loginBtn} onPress={() => setTab('profile')}>
                  <Text style={s.loginBtnText}>Go to profile</Text></TouchableOpacity>
                <TouchableOpacity style={s.loginGithub} onPress={signOut}>
                  <Text style={s.loginGoogleText}>Sign out</Text></TouchableOpacity>
              </View>
            ) : (
              <View>
                <TextInput style={s.loginInput}
                  placeholder={loginType === 'kids' ? '👤  Parent username or E-mail' : '👤  Username or E-mail'}
                  placeholderTextColor="rgba(255,255,255,0.85)"
                  value={authEmail} onChangeText={setAuthEmail} autoCapitalize="none"
                  autoComplete="username" />
                <TextInput style={s.loginInput} placeholder="🔑  Password"
                  placeholderTextColor="rgba(255,255,255,0.85)"
                  value={authPassword} onChangeText={setAuthPassword} secureTextEntry
                  autoComplete="password" />
                <TouchableOpacity style={s.loginForgot} onPress={() => Alert.alert('Forgot password?',
                  'Password reset is not ready yet — it needs a mail sender (docs/AUTH.md). ' +
                  'Sign in with Google/GitHub if you used those, or register a new account.')}>
                  <Text style={s.loginForgotText}>Forgot password?</Text></TouchableOpacity>
                <TouchableOpacity style={[s.loginBtn, loginType === 'kids' && s.loginBtnKids]}
                  onPress={() => emailAuth(false)} accessibilityLabel="Sign in with email">
                  <Text style={s.loginBtnText}>Welcome Back</Text></TouchableOpacity>
                <TouchableOpacity style={s.loginGoogle} onPress={() => oauth('google')}>
                  <Text style={s.loginGoogleText}><Text style={s.loginG}>G</Text>  Continue with Google</Text></TouchableOpacity>
                <TouchableOpacity style={s.loginGithub} onPress={() => oauth('github')}>
                  <Text style={s.loginGoogleText}>◆  Continue with GitHub</Text></TouchableOpacity>
                <Text style={s.loginRegister}>Not a member yet?{' '}
                  <Text style={s.loginRegisterLink} onPress={() => {
                    setSignupType(loginType); setTab('signup'); }}>Register</Text></Text>
                <Text style={s.loginNote}>{apiUrl
                  ? 'Accounts live on your connected backend.'
                  : 'No backend connected: email accounts are device-local here. Google/GitHub are setup-needed until a backend + OAuth app are connected.'}
                  {' '}Passwords are hashed, never stored plain.</Text>
              </View>
            )}
          </View>
        </ScrollView>
      )}

      {tab === 'signup' && (
        <ScrollView contentContainerStyle={s.signupPage} keyboardShouldPersistTaps="handled">
          <ParkScene />
          <Text style={[s.h1, s.parkTitle]}>Create account</Text>
          <Text style={s.muted}>Pick who the account is for:</Text>
          {/* Adult | Kids Safe toggle like Ji's photo */}
          <View style={s.signupToggle} accessibilityRole="tablist">
            <TouchableOpacity style={[s.signupToggleBtn, signupType === 'adult' && s.signupAdultOn]}
              onPress={() => setSignupType('adult')} accessibilityRole="tab"
              accessibilityState={{ selected: signupType === 'adult' }}>
              <Text style={s.signupToggleText}>Adult</Text></TouchableOpacity>
            <TouchableOpacity style={[s.signupToggleBtn, signupType === 'kids' && s.signupKidsOn]}
              onPress={() => setSignupType('kids')} accessibilityRole="tab"
              accessibilityState={{ selected: signupType === 'kids' }}>
              <Text style={s.signupToggleText}>Kids Safe</Text></TouchableOpacity>
          </View>
          <Text style={s.muted}>{signupType === 'kids'
            ? '🛡 A parent or guardian creates this account. Kids Safe is private, parent-approved contacts only, no stranger messages, no outside links.'
            : 'Your own Rowdy Social account — photo posts, stories, reels and short text posts.'}</Text>
          {session ? (
            <View style={s.card}>
              <Text style={s.muted}>You are signed in as {session.user.name} (
                {session.user.accountType === 'kids' ? 'Kids Safe parent account' : 'Adult account'}).</Text>
              <TouchableOpacity style={s.bigBtn} onPress={() => setTab('profile')}>
                <Text style={s.bigBtnText}>Go to profile</Text></TouchableOpacity>
            </View>
          ) : (
            <View style={s.card}>
              <TextInput style={s.input} placeholder={signupType === 'kids' ? 'Parent name' : 'Name'}
                value={authName} onChangeText={setAuthName} autoComplete="name" />
              {signupType === 'kids' && (
                <TextInput style={s.input} placeholder="Kid display name" value={kidName}
                  onChangeText={setKidName} />)}
              <TextInput style={s.input} placeholder={signupType === 'kids' ? 'Parent email' : 'Email'}
                value={authEmail} onChangeText={setAuthEmail} autoCapitalize="none"
                keyboardType="email-address" autoComplete="email" />
              <TextInput style={s.input}
                placeholder={(signupType === 'kids' ? 'Parent password' : 'Password') + ' (8+ characters)'}
                value={authPassword} onChangeText={setAuthPassword} secureTextEntry autoComplete="password" />
              <TextInput style={s.input} placeholder="Confirm password" value={authConfirm}
                onChangeText={setAuthConfirm} secureTextEntry autoComplete="password" />
              {signupType === 'kids' && (
                <TextInput style={s.input} placeholder="Parent PIN (4-8 digits)" value={parentPin}
                  onChangeText={setParentPin} secureTextEntry keyboardType="number-pad" />)}
              <TouchableOpacity style={s.checkRow} onPress={() => setAuthAgree(!authAgree)}
                accessibilityRole="checkbox" accessibilityState={{ checked: authAgree }}>
                <Text style={s.checkBox}>{authAgree ? '☑' : '☐'}</Text>
                <Text style={[s.muted, { flex: 1 }]}>{signupType === 'kids'
                  ? 'I am the parent or guardian creating this Kids Safe account.'
                  : 'I am 18 or older.'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.bigBtn, signupType === 'kids' && s.kidsBtn]}
                onPress={() => emailAuth(true)}>
                <Text style={s.bigBtnText}>Create {signupType === 'kids' ? 'Kids Safe' : 'Adult'} account</Text>
              </TouchableOpacity>
              <Text style={s.muted}>{apiUrl
                ? 'Account is created on your connected backend.'
                : 'No backend connected: device-local account on this phone. Connect a backend in Profile for backend accounts.'}
                {' '}Passwords are hashed, never stored plain.</Text>
              <TouchableOpacity style={[s.bigBtn, s.ghostBtn]} onPress={() => setTab('login')}>
                <Text style={s.bigBtnText}>Already have an account? Sign in</Text></TouchableOpacity>
            </View>
          )}
        </ScrollView>
      )}

      {tab === 'activity' && (
        <ScrollView contentContainerStyle={s.page}>
          <Text style={s.h1}>Activity</Text>
          <Text style={s.muted}>Likes and comments on your posts.</Text>
          {me.posts.filter((x) => !x.sample && (x.likes.length || x.comments.length)).length
            ? me.posts.filter((x) => !x.sample && (x.likes.length || x.comments.length)).map((x) => (
              <View key={x.id} style={[s.card, s.row]}>
                <Text style={s.activityHeart}>♡</Text>
                <View style={{ flex: 1 }}>
                  <Text style={s.bold}>{x.likes.length} likes · {x.comments.length} comments</Text>
                  <Text style={s.muted}>“{x.text.slice(0, 80)}”</Text>
                </View>
              </View>))
            : <View style={s.card}><Text style={s.muted}>No activity yet. Likes and comments on your posts show here.</Text></View>}
        </ScrollView>
      )}

      {tab === 'profile' && (
        <ScrollView contentContainerStyle={s.page}>
          <View style={s.profileHead}>
            <View>
              <View style={[s.avatar, s.bigAvatar, { backgroundColor: '#d4d4d8' }]}>
                <Text style={[s.bigAvatarText, { color: '#52525b' }]}>{me.profile.name.charAt(0)}</Text></View>
              <TouchableOpacity style={s.avatarPlus} onPress={addStory} accessibilityLabel="Add story">
                <Text style={s.avatarPlusText}>＋</Text></TouchableOpacity>
            </View>
            <View style={s.profileStats}>
              {[[me.posts.filter((x) => !x.sample).length, 'Posts'],
                [me.following.length, 'Following'],
                [(me.saved || []).length, 'Saved']].map(([n, label]) => (
                <View key={label} style={s.statCol}>
                  <Text style={s.statNum}>{n}</Text><Text style={s.statLabel}>{label}</Text>
                </View>
              ))}
            </View>
          </View>
          <Text style={s.bold}>{me.profile.name}</Text>
          <Text style={s.postText}>{me.profile.bio}</Text>
          <Text style={s.muted}>{me.profile.handle}{me.profile.isPrivate ? ' · 🔒 Private' : ' · Public'} · {db.mode === 'kids' ? 'Kids Safe' : 'Adult'} · No fake followers.</Text>
          <TouchableOpacity style={s.editProfileBtn} accessibilityRole="button"
            onPress={() => { setEditName(me.profile.name); setEditHandle(me.profile.handle);
              setEditBio(me.profile.bio); setEditOpen(!editOpen); }}>
            <Text style={s.editProfileText}>Edit Profile</Text></TouchableOpacity>
          {editOpen && (
            <View style={s.card}>
              <TextInput style={s.input} placeholder="Name" value={editName} onChangeText={setEditName} />
              <TextInput style={s.input} placeholder="@handle" value={editHandle}
                onChangeText={setEditHandle} autoCapitalize="none" />
              <TextInput style={s.input} placeholder="Bio" value={editBio} onChangeText={setEditBio} />
              <TouchableOpacity style={s.bigBtn} onPress={() => {
                mutate((d, m) => {
                  m.profile.name = C.cleanText(editName, 40) || m.profile.name;
                  const h = C.cleanText(editHandle, 30).replace(/\s/g, '');
                  if (h) m.profile.handle = h.charAt(0) === '@' ? h : '@' + h;
                  m.profile.bio = C.cleanText(editBio, 160);
                });
                setEditOpen(false); Alert.alert('Profile', 'Profile saved on this device.');
              }}><Text style={s.bigBtnText}>Save profile</Text></TouchableOpacity>
            </View>
          )}
          <Text style={[s.bold, { marginTop: 20 }]}>Story Highlights</Text>
          <Text style={s.muted}>Keep your favorite stories on your profile.</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 14 }}>
            <TouchableOpacity style={s.story} onPress={addStory}>
              <View style={[s.ring, s.highlightAdd]}><Text style={s.highlightPlus}>＋</Text></View>
              <Text style={s.storyLabel}>New</Text></TouchableOpacity>
            {me.stories.map((st) => (
              <TouchableOpacity key={st.id} style={s.story} onPress={() => setStory(st)}>
                <View style={[s.ring, { backgroundColor: st.color }]}><Text style={s.ringText}>{st.author.charAt(0)}</Text></View>
                <Text style={s.storyLabel}>{st.sample ? 'Sample' : st.author}</Text></TouchableOpacity>
            ))}
          </ScrollView>
          <View style={s.feedTabs}>
            {[['posts', '▦'], ['reels', '▶'], ['saved', '⌖']].map(([key, label]) => (
              <TouchableOpacity key={key} onPress={() => setProfileTab(key)} style={[s.feedTab, profileTab === key && s.feedTabOn]}>
                <Text style={[s.profileTabIcon, profileTab === key && s.feedTabTextOn]}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {profileTab === 'reels' ? (
            <View style={s.grid}>
              {me.reels.map((r) => (
                <TouchableOpacity key={r.id} style={[s.gridTile, { backgroundColor: r.color }]} onPress={() => setTab('reels')}>
                  <Text style={s.gridPlay}>▶</Text><Text style={s.gridCaption}>{r.caption}{r.sample ? ' · SAMPLE' : ''}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : profileTab === 'saved' ? (
            me.posts.filter((p) => (me.saved || []).includes(p.id)).length
              ? me.posts.filter((p) => (me.saved || []).includes(p.id)).map((p) => <PostCard key={p.id} p={p} />)
              : <Text style={s.muted}>No tagged posts yet — posts you save show here.</Text>
          ) : (
            <View>
              <View style={s.grid}>
                {(me.posts.filter((p) => !p.sample).length
                  ? me.posts.filter((p) => !p.sample)
                  : me.posts.filter((p) => p.sample)).map((p, i) => (
                  <View key={p.id} style={[s.gridTile, { backgroundColor:
                    ['#f97316', '#ec4899', '#8b5cf6', '#ef4444', '#f59e0b', '#db2777'][i % 6] }]}>
                    <Text style={s.gridCaption}>{p.sample ? 'SAMPLE · ' : ''}{p.text || 'Photo post'}</Text>
                    <Text style={s.gridCaption}>♥ {p.likes.length} · 💬 {p.comments.length}</Text>
                  </View>
                ))}
              </View>
              {me.posts.filter((p) => !p.sample).length
                ? me.posts.filter((p) => !p.sample).map((p) => <PostCard key={p.id} p={p} />)
                : (
                  <View style={s.firstPost}>
                    <View style={s.firstPostIcon}><Text style={s.firstPostIconText}>📸</Text></View>
                    <Text style={s.firstPostTitle}>No posts yet</Text>
                    <Text style={s.muted}>Share your first photo or short post with Rowdy Social.</Text>
                    <TouchableOpacity style={s.firstPostBtn} onPress={() => setTab('create')} accessibilityLabel="Create your first post">
                      <View style={s.firstPostPlus}><Text style={s.firstPostPlusText}>＋</Text></View>
                      <Text style={s.bigBtnText}>Create your first post</Text>
                    </TouchableOpacity>
                  </View>
                )}
            </View>
          )}

          <View style={s.card}>
            <Text style={s.bold}>Account — email, Google, GitHub</Text>
            {session ? (
              <View>
                <Text style={s.muted}>Signed in as {session.user.name} ({session.user.handle})
                  {session.user.email ? ' · ' + session.user.email : ''} with{' '}
                  {session.user.providers.join(' + ')} ·{' '}
                  {session.source === 'backend' ? 'backend account' : 'device-local account'}.</Text>
                <Text style={s.muted}>Kids Safe uses this adult/parent account.</Text>
                <TouchableOpacity style={[s.bigBtn, s.ghostBtn]} onPress={signOut}>
                  <Text style={s.bigBtnText}>Sign out</Text></TouchableOpacity>
              </View>
            ) : (
              <View>
                <Text style={s.muted}>{apiUrl
                  ? 'Accounts live on your connected backend.'
                  : 'No backend connected: email accounts are device-local here. Connect a backend below for backend accounts + Google/GitHub.'}</Text>
                <TouchableOpacity style={[s.bigBtn, s.oauthBtn]} onPress={() => oauth('google')}>
                  <Text style={s.oauthBtnText}>G  Continue with Google</Text></TouchableOpacity>
                <TouchableOpacity style={[s.bigBtn, s.oauthBtn]} onPress={() => oauth('github')}>
                  <Text style={s.oauthBtnText}>◆  Continue with GitHub</Text></TouchableOpacity>
                <TextInput style={s.input} placeholder="Name (new account)" value={authName}
                  onChangeText={setAuthName} autoComplete="name" />
                <TextInput style={s.input} placeholder="Email" value={authEmail}
                  onChangeText={setAuthEmail} autoCapitalize="none" keyboardType="email-address"
                  autoComplete="email" />
                <TextInput style={s.input} placeholder="Password (8+ characters)" value={authPassword}
                  onChangeText={setAuthPassword} secureTextEntry autoComplete="password" />
                <TouchableOpacity style={s.bigBtn} onPress={() => emailAuth(false)}>
                  <Text style={s.bigBtnText}>Sign in with email</Text></TouchableOpacity>
                <TouchableOpacity style={s.bigBtn} onPress={() => setTab('login')}>
                  <Text style={s.bigBtnText}>Open login screen</Text></TouchableOpacity>
                <TouchableOpacity style={[s.bigBtn, s.ghostBtn]} onPress={() => setTab('signup')}>
                  <Text style={s.bigBtnText}>Create account</Text></TouchableOpacity>
                <Text style={s.muted}>Passwords are hashed, never stored plain. No email
                  verification or password reset yet (docs/AUTH.md).</Text>
              </View>
            )}
          </View>
          <View style={s.card}>
            <Text style={s.bold}>Real-time backend</Text>
            <Text style={s.muted}>Run npm run backend (Node :8796) or npm run backend:python
              (Python :8798), paste its address, and posts/likes/comments/stories/messages/
              typing/presence go live. On a phone use your computer's network address, not localhost.</Text>
            <TextInput style={s.input} placeholder="http://192.168.1.10:8798" value={apiDraft}
              onChangeText={setApiDraft} autoCapitalize="none" />
            <TouchableOpacity style={s.bigBtn} onPress={connectBackend}>
              <Text style={s.bigBtnText}>{liveOn ? '● Live — reconnect' : 'Connect real-time'}</Text></TouchableOpacity>
          </View>
          <View style={s.card}>
            <Text style={s.bold}>Languages — not just JavaScript</Text>
            {[
              ['TypeScript', 'Website (website/ts/, compiled to JS) — live'],
              ['Python', 'Backend API option (backend-python/) — connect on website Languages page'],
              ['Kotlin', 'Android layer (languages/kotlin/) — feed, Kids Safety, API client'],
              ['Swift', 'iOS layer (languages/swift/) — feed, Kids Safety, API client'],
              ['Scala + Java', 'Timeline service (languages/scala-java/)'],
              ['C++', 'Feed ranking (languages/cpp/) — compiled + tested'],
              ['PHP / Hack', 'Web tier service (languages/php-hack/)'],
              ['GraphQL', 'API schema (languages/graphql/)'],
              ['JavaScript', 'This Expo app + Node backend (backend/)'],
            ].map(([name, part]) => (
              <Text key={name} style={s.comment}><Text style={s.bold}>{name}</Text> — {part}</Text>
            ))}
            <Text style={s.muted}>Full list + backend connect: Languages page on the website.</Text>
          </View>
        </ScrollView>
      )}

      {story && (
        <TouchableOpacity style={[s.storyViewer, { backgroundColor: story.color }]} onPress={() => setStory(null)}>
          <Text style={s.bold}>{story.author}{story.sample ? ' · SAMPLE' : ''}</Text>
          <Text style={s.storyBig}>{story.text}</Text>
          <Text style={s.muted}>Tap to close</Text>
        </TouchableOpacity>
      )}

      <View style={s.bottomNav}>
        {/* Home is the Rowdy Social logo above; bottom bar keeps only the ⌂ icon, no "Home" word. */}
        {[['home', '⌂', ''], ['search', '⌕', 'Search'], ['create', '⊞', 'Create'],
          ['activity', '♡', 'Activity'], ['profile', '◉', 'Profile']].map(([key, icon, label]) => (
          <TouchableOpacity key={key} style={s.navItem} onPress={() => setTab(key)}
            accessibilityRole="button" accessibilityLabel={label || 'Home'}>
            <Text style={[s.navIcon, tab === key && s.navOn]}>{icon}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#ffffff' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: '#efefef' },
  logoBadge: { width: 38, height: 38, borderRadius: 11, backgroundColor: '#f97316', alignItems: 'center', justifyContent: 'center' },
  logoText: { color: '#fff', fontWeight: '900', fontSize: 21 },
  logoTap: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  logo: { color: '#111111', fontWeight: '900', fontSize: 23, letterSpacing: -0.5, textAlign: 'center' },
  modeBtn: { borderWidth: 1, borderColor: '#dbdbdb', backgroundColor: '#efefef', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  modeOn: { backgroundColor: '#dc2626', borderColor: '#dc2626' },
  kidsOn: { backgroundColor: '#16a34a', borderColor: '#16a34a' },
  modeText: { color: '#111111', fontWeight: '800', fontSize: 13 },
  modeTextOn: { color: '#ffffff' },
  modeRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 8 },
  headerIcon: { color: '#111111', fontSize: 25, minWidth: 40, textAlign: 'center' },
  nickname: { color: '#111111', fontWeight: '800', fontSize: 20 },
  redDot: { position: 'absolute', top: 2, right: 6, width: 11, height: 11, borderRadius: 6, backgroundColor: '#ef4444', borderWidth: 2, borderColor: '#ffffff' },
  profileMenu: { borderWidth: 1, borderColor: '#dbdbdb', borderRadius: 14, marginHorizontal: 16, padding: 8, backgroundColor: '#ffffff' },
  menuRow: { color: '#111111', fontWeight: '650', padding: 11, fontSize: 15 },
  profileHead: { flexDirection: 'row', alignItems: 'center', gap: 26, marginBottom: 12 },
  avatarPlus: { position: 'absolute', right: 0, bottom: 2, width: 27, height: 27, borderRadius: 14, backgroundColor: '#0095f6', alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#ffffff' },
  avatarPlusText: { color: '#ffffff', fontWeight: '900', fontSize: 15 },
  profileStats: { flex: 1, flexDirection: 'row' },
  statCol: { flex: 1, alignItems: 'center' },
  statNum: { color: '#111111', fontWeight: '900', fontSize: 18 },
  statLabel: { color: '#262626', fontSize: 14 },
  editProfileBtn: { backgroundColor: '#efefef', borderWidth: 1, borderColor: '#dbdbdb', borderRadius: 10, padding: 11, alignItems: 'center', marginTop: 14, minHeight: 44, justifyContent: 'center' },
  editProfileText: { color: '#111111', fontWeight: '700', fontSize: 15 },
  highlightAdd: { backgroundColor: '#ffffff', borderColor: '#dbdbdb' },
  highlightPlus: { color: '#111111', fontSize: 26, fontWeight: '300' },
  profileTabIcon: { color: '#a3a3a3', fontSize: 25 },
  activityHeart: { color: '#111111', fontSize: 30 },
  page: { padding: 16, paddingBottom: 30 },
  h1: { color: '#111111', fontSize: 27, fontWeight: '900', marginBottom: 6 },
  muted: { color: '#737373', lineHeight: 20 },
  bold: { color: '#111111', fontWeight: '800' },
  card: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#dbdbdb', borderRadius: 18, padding: 14, marginTop: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontWeight: '900', fontSize: 18 },
  bigAvatar: { width: 84, height: 84, borderRadius: 42 },
  bigAvatarText: { color: '#fff', fontWeight: '900', fontSize: 38 },
  art: { borderRadius: 14, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  artText: { color: '#fff', fontSize: 34, fontWeight: '900' },
  artSub: { color: 'rgba(255,255,255,.85)', fontWeight: '800', marginTop: 8, letterSpacing: 2 },
  postText: { color: '#111111', fontSize: 16, lineHeight: 23, marginVertical: 10 },
  act: { color: '#111111', fontWeight: '800', padding: 8 },
  liked: { color: '#fb7185' },
  comment: { color: '#262626', paddingVertical: 5, lineHeight: 20 },
  input: { backgroundColor: '#fafafa', color: '#111111', borderWidth: 1, borderColor: '#dbdbdb',
    borderRadius: 12, padding: 12, marginTop: 10 },
  textarea: { minHeight: 110, textAlignVertical: 'top' },
  smallBtn: { backgroundColor: '#efefef', borderWidth: 1, borderColor: '#dbdbdb', borderRadius: 999,
    paddingHorizontal: 13, paddingVertical: 8, marginTop: 10 },
  smallBtnText: { color: '#111111', fontWeight: '800', fontSize: 13 },
  bigBtn: { backgroundColor: '#dc2626', borderRadius: 999, padding: 15, alignItems: 'center', marginTop: 16 },
  firstPost: { alignItems: 'center', padding: 28, marginTop: 14, borderWidth: 1, borderColor: '#dbdbdb', borderRadius: 20, backgroundColor: '#ffffff' },
  firstPostIcon: { width: 76, height: 76, borderRadius: 24, backgroundColor: '#f97316', alignItems: 'center', justifyContent: 'center', marginBottom: 14, transform: [{ rotate: '-4deg' }], shadowColor: '#dc2626', shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 8 },
  firstPostIconText: { fontSize: 36 },
  firstPostTitle: { color: '#111111', fontWeight: '900', fontSize: 24, marginBottom: 6 },
  firstPostBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#e11d48', borderRadius: 999, paddingVertical: 16, paddingHorizontal: 28, marginTop: 20, shadowColor: '#db2777', shadowOpacity: 0.45, shadowRadius: 20, shadowOffset: { width: 0, height: 12 }, elevation: 8 },
  firstPostPlus: { width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.25)', alignItems: 'center', justifyContent: 'center' },
  firstPostPlusText: { color: '#fff', fontWeight: '900', fontSize: 16 }, 
  ghostBtn: { backgroundColor: '#737373' },
  oauthBtn: { backgroundColor: '#ffffff' },
  oauthBtnText: { color: '#111111', fontWeight: '900', fontSize: 16 },
  bigBtnText: { color: '#fff', fontWeight: '900', fontSize: 16 },
  story: { alignItems: 'center', marginRight: 14, width: 72 },
  ring: { width: 64, height: 64, borderRadius: 32, borderWidth: 3, borderColor: '#ec4899',
    alignItems: 'center', justifyContent: 'center' },
  ringText: { color: '#fff', fontWeight: '900', fontSize: 24 },
  storyLabel: { color: '#111111', fontSize: 11, marginTop: 5 },
  reel: { justifyContent: 'center', alignItems: 'center', margin: 12, borderRadius: 22, overflow: 'hidden' },
  reelPlay: { color: 'rgba(255,255,255,.92)', fontSize: 76 },
  reelSample: { color: '#fff', fontWeight: '900', letterSpacing: 2, marginTop: 10 },
  reelMeta: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,.55)', padding: 16 },
  storyViewer: { position: 'absolute', top: 70, left: 14, right: 14, bottom: 90, borderRadius: 22,
    padding: 20, justifyContent: 'center', zIndex: 10 },
  storyBig: { color: '#fff', fontSize: 32, fontWeight: '900', lineHeight: 40, marginVertical: 24 },
  bottomNav: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#dbdbdb', backgroundColor: '#ffffff', paddingVertical: 6 },
  navItem: { flex: 1, alignItems: 'center', minHeight: 48 },
  navIcon: { color: '#111111', fontSize: 27 },
  navLabel: { color: '#737373', fontSize: 11, fontWeight: '700' },
  navOn: { color: '#111111', fontWeight: '900' },
  feedTabs: { flexDirection: 'row', justifyContent: 'space-around', borderTopWidth: 1, borderTopColor: '#dbdbdb', borderBottomWidth: 1, borderBottomColor: '#efefef', marginBottom: 8 },
  feedTab: { paddingVertical: 11 },
  feedTabOn: { borderBottomWidth: 3, borderBottomColor: '#f97316' },
  feedTabText: { color: '#737373', fontWeight: '800', fontSize: 16 },
  feedTabTextOn: { color: '#111111' },
  likeLine: { color: '#111111', fontWeight: '800', fontSize: 14, marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 3, marginVertical: 3 },
  gridTile: { width: '32.5%', aspectRatio: 1, borderRadius: 0, padding: 10, justifyContent: 'flex-end' },
  gridPlay: { color: '#fff', fontSize: 36, textAlign: 'center' },
  gridCaption: { color: '#fff', fontSize: 11, fontWeight: '700', lineHeight: 15 },
  searchInput: { fontSize: 16, borderRadius: 14 },
  loginPage: { flexGrow: 1, backgroundColor: '#0b2347', padding: 22, paddingTop: 44,
    paddingBottom: 110, justifyContent: 'center', overflow: 'hidden' },
  loginWave: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(96,165,250,0.35)' },
  loginWaveA: { width: 420, height: 300, top: -110, right: -140 },
  loginWaveB: { width: 380, height: 280, bottom: 40, left: -160, backgroundColor: 'rgba(37,99,235,0.5)' },
  loginWaveC: { width: 300, height: 220, top: 300, right: -170, backgroundColor: 'rgba(147,197,253,0.28)' },
  loginCard: { alignSelf: 'center', width: '100%', maxWidth: 430 },
  loginLogo: { width: 62, height: 62, borderRadius: 19, backgroundColor: '#e11d48',
    alignSelf: 'center', alignItems: 'center', justifyContent: 'center', marginBottom: 12,
    shadowColor: '#0f172a', shadowOpacity: 0.4, shadowRadius: 18, shadowOffset: { width: 0, height: 10 } },
  loginLogoText: { color: '#fff', fontWeight: '900', fontSize: 31 },
  loginTitle: { color: '#fff', fontWeight: '900', fontSize: 38, textAlign: 'center' },
  loginSub: { color: 'rgba(255,255,255,0.88)', fontSize: 15, textAlign: 'center', marginTop: 8 },
  loginNote: { color: '#dbeafe', fontSize: 14, lineHeight: 20, textAlign: 'center', marginVertical: 8 },
  loginInput: { borderWidth: 1.5, borderColor: 'rgba(191,219,254,0.75)', borderRadius: 9,
    backgroundColor: 'rgba(30,64,175,0.28)', color: '#fff', fontSize: 16,
    paddingHorizontal: 14, paddingVertical: 14, marginTop: 13 },
  loginForgot: { alignSelf: 'flex-end', paddingVertical: 8, paddingHorizontal: 2 },
  loginForgotText: { color: 'rgba(255,255,255,0.9)', fontSize: 13.5 },
  loginBtn: { borderWidth: 1.5, borderColor: '#22c55e', backgroundColor: 'rgba(22,163,74,0.2)',
    borderRadius: 9, paddingVertical: 15, alignItems: 'center', marginTop: 6 },
  loginBtnKids: { borderColor: '#2dd4bf', backgroundColor: 'rgba(20,184,166,0.2)' },
  loginBtnText: { color: '#dcfce7', fontWeight: '900', fontSize: 16.5 },
  loginGoogle: { backgroundColor: '#050505', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.25)',
    borderRadius: 9, paddingVertical: 15, alignItems: 'center', marginTop: 13 },
  loginGithub: { backgroundColor: 'rgba(15,23,42,0.72)', borderWidth: 1.5,
    borderColor: 'rgba(191,219,254,0.4)', borderRadius: 9, paddingVertical: 15,
    alignItems: 'center', marginTop: 13 },
  loginGoogleText: { color: '#fff', fontWeight: '800', fontSize: 15.5 },
  loginG: { color: '#fbbc05', fontWeight: '900', fontSize: 17 },
  loginRegister: { color: 'rgba(255,255,255,0.85)', fontSize: 14.5, textAlign: 'center', marginTop: 18 },
  loginRegisterLink: { color: '#93c5fd', fontWeight: '900' },
  parkScene: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  authBgVideo: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  authBgShade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(2,6,23,0.28)' },
  parkMoon: { position: 'absolute', right: 34, top: 42, width: 54, height: 54, borderRadius: 27, backgroundColor: '#fef9c3' },
  parkTree: { position: 'absolute', bottom: 90, width: 130, height: 330, borderRadius: 70, backgroundColor: 'rgba(20,83,45,0.82)' },
  parkTreeL: { left: -58 }, parkTreeR: { right: -58 },
  parkLamp: { position: 'absolute', bottom: 150, width: 7, height: 230, backgroundColor: '#111827' },
  parkLampL: { left: 42 }, parkLampR: { right: 42 },
  parkLampGlow: { position: 'absolute', left: -14, top: -28, width: 34, height: 34, borderRadius: 17, backgroundColor: '#fde68a' },
  parkFountain: { position: 'absolute', left: '18%', right: '18%', bottom: 34, height: 190, alignItems: 'center' },
  parkJet: { width: 7, height: 128, borderRadius: 4, backgroundColor: 'rgba(186,230,253,0.9)' },
  parkBasin: { width: '100%', height: 58, borderRadius: 999, backgroundColor: 'rgba(3,105,161,0.9)', borderWidth: 8, borderColor: '#334155' },
  parkOwl: { position: 'absolute', left: 34, top: 190, width: 36, height: 44, borderRadius: 20, backgroundColor: '#0b1220' },
  parkEye: { position: 'absolute', left: 8, top: 14, width: 6, height: 6, borderRadius: 3, backgroundColor: '#fde68a' },
  parkCat: { position: 'absolute', right: 54, bottom: 92, width: 56, height: 28, borderRadius: 20, backgroundColor: '#050914' },
  parkCatHead: { position: 'absolute', left: -12, top: -14, width: 28, height: 26, borderRadius: 14, backgroundColor: '#050914' },
  parkFirefly: { position: 'absolute', width: 6, height: 6, borderRadius: 3, backgroundColor: '#fef08a' },
  signupPage: { flexGrow: 1, backgroundColor: '#0b2347', padding: 20, paddingTop: 34 },
  parkTitle: { color: '#fff' },
  signupToggle: { flexDirection: 'row', backgroundColor: '#1c1c22', borderRadius: 999, padding: 4, marginVertical: 14 },
  signupToggleBtn: { flex: 1, borderRadius: 999, paddingVertical: 16, alignItems: 'center', minHeight: 58, justifyContent: 'center' },
  signupAdultOn: { backgroundColor: '#dc2626' },
  signupKidsOn: { backgroundColor: '#14b8a6' },
  signupToggleText: { color: '#fff', fontWeight: '800', fontSize: 19 },
  kidsBtn: { backgroundColor: '#14b8a6' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, minHeight: 44 },
  checkBox: { color: '#111111', fontSize: 24 },
  chip: { backgroundColor: '#efefef', borderWidth: 1, borderColor: '#dbdbdb', borderRadius: 999,
    paddingHorizontal: 14, paddingVertical: 9, marginRight: 8, marginBottom: 8 },
  chipOn: { backgroundColor: '#db2777', borderColor: '#db2777' },
  chipText: { color: '#111111', fontWeight: '800', fontSize: 13 },
  chipTextOn: { color: '#fff' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  searchHead: { color: '#111111', fontSize: 20, fontWeight: '900', marginTop: 18, marginBottom: 4 },
});
