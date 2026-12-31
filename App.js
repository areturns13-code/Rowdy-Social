/* Rowdy Social — Expo app (iPhone + Android). Original code.
   Kids Safe + Adult modes, feed, stories, reels, create, profile, messages.
   Data saves on the device (AsyncStorage). Sample posts are labelled SAMPLE
   and are not real users. Real accounts need the backend connected. */
import React, { useEffect, useMemo, useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet,
  SafeAreaView, Alert, FlatList, Dimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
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

export default function App() {
  const [db, setDb] = useState(freshDb());
  const [tab, setTab] = useState('home');
  const [draft, setDraft] = useState('');
  const [commentDraft, setCommentDraft] = useState({});
  const [story, setStory] = useState(null);
  const [msgTo, setMsgTo] = useState('');
  const [msgText, setMsgText] = useState('');
  const [feedTab, setFeedTab] = useState('foryou');
  const [profileTab, setProfileTab] = useState('posts');

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((raw) => { if (raw) setDb(JSON.parse(raw)); }).catch(() => {});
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
    setDraft(''); setTab('home');
  }
  function addStory() {
    Alert.prompt('Your story', 'Story text', (text) => {
      if (!text) return;
      if (db.mode === 'kids' && C.containsBlocked(text).length) { Alert.alert('Kids Safe', 'Some words are blocked.'); return; }
      mutate((d, m) => m.stories.unshift({ id: C.makeId('story'), author: m.profile.name,
        text: C.cleanText(text, C.MAX_STORY_CHARS), color: m.profile.color, createdAt: Date.now(), sample: false }));
    });
  }
  function sendMessage() {
    const gate = C.canDM(ctx, msgTo);
    if (!gate.ok) { Alert.alert('Messages', gate.reason); return; }
    if (!C.cleanText(msgText)) return;
    if (db.mode === 'kids' && C.containsBlocked(msgText).length) { Alert.alert('Kids Safe', 'Some words are blocked.'); return; }
    mutate((d, m) => {
      let t = m.threads.find((x) => x.to.toLowerCase() === msgTo.toLowerCase());
      if (!t) { t = { id: C.makeId('thread'), to: msgTo, messages: [] }; m.threads.unshift(t); }
      t.messages.push({ from: 'me', text: C.cleanText(msgText, 500), createdAt: Date.now() });
    });
    setMsgText('');
    Alert.alert('Saved', 'Message saved on this device. Real sending needs accounts + backend.');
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
          <TouchableOpacity onPress={() => mutate((d, m) => {
            const target = m.posts.find((x) => x.id === p.id); C.toggleLike(target, m.profile.handle);
          })}><Text style={[s.act, liked && s.liked]}>♥ {p.likes.length}</Text></TouchableOpacity>
          <Text style={s.act}>💬 {p.comments.length}</Text>
          <TouchableOpacity onPress={() => mutate((d, m) => {
            const target = m.posts.find((x) => x.id === p.id); C.toggleRepost(target, m.profile.handle);
          })}><Text style={[s.act, (p.reposts || []).includes(me.profile.handle) && s.liked]}>🔁 {(p.reposts || []).length}</Text></TouchableOpacity>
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
            mutate((d, m) => {
              const target = m.posts.find((x) => x.id === p.id);
              C.addComment(target, d.mode, m.profile.name, commentDraft[p.id]);
            });
            setCommentDraft({ ...commentDraft, [p.id]: '' });
          }}><Text style={s.smallBtnText}>Post</Text></TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <SafeAreaView style={s.root}>
      <View style={s.header}>
        {/* Rowdy Social logo is Home — tap it to go home. */}
        <TouchableOpacity style={s.logoTap} accessibilityRole="button"
          accessibilityLabel="Rowdy Social — home" onPress={() => setTab('home')}>
          <View style={s.logoBadge}><Text style={s.logoText}>R</Text></View>
          <Text style={s.logo}>Rowdy Social</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[s.modeBtn, db.mode === 'adult' && s.modeOn]} onPress={() => setMode('adult')}>
          <Text style={s.modeText}>Adult</Text></TouchableOpacity>
        <TouchableOpacity style={[s.modeBtn, db.mode === 'kids' && s.kidsOn]} onPress={() => setMode('kids')}>
          <Text style={s.modeText}>Kids Safe</Text></TouchableOpacity>
      </View>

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
                ? 'Only parent-approved contacts.' : 'Device-only threads until accounts + backend are connected.'}</Text>
              <TextInput style={s.input} placeholder="Message who?" value={msgTo} onChangeText={setMsgTo} />
              <TextInput style={s.input} placeholder="Write a message…" value={msgText} onChangeText={setMsgText} />
              <TouchableOpacity style={s.bigBtn} onPress={sendMessage}>
                <Text style={s.bigBtnText}>Send (this device)</Text></TouchableOpacity>
              {me.threads.map((t) => (
                <View key={t.id} style={s.card}><Text style={s.bold}>{t.to}</Text>
                  {t.messages.map((m, i) => <Text key={i} style={s.comment}>{m.text}</Text>)}</View>
              ))}
            </View>
          )}
        </ScrollView>
      )}

      {tab === 'profile' && (
        <ScrollView contentContainerStyle={s.page}>
          <View style={[s.avatar, s.bigAvatar, { backgroundColor: me.profile.color }]}>
            <Text style={s.bigAvatarText}>{me.profile.name.charAt(0)}</Text></View>
          <Text style={s.h1}>{me.profile.name}</Text>
          <Text style={s.muted}>{me.profile.handle}{me.profile.isPrivate ? ' · 🔒 Private' : ''} · {db.mode === 'kids' ? 'Kids Safe' : 'Adult'}</Text>
          <Text style={s.postText}>{me.profile.bio}</Text>
          <Text style={s.muted}>{me.posts.filter((p) => !p.sample).length} posts · {me.following.length} following</Text>
          <Text style={[s.muted, { marginTop: 14 }]}>Profile saves on this device. No fake followers —
            real accounts need the backend connected. Parental controls: Kids + Parents on the website.</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 16 }}>
            {me.stories.map((st) => (
              <TouchableOpacity key={st.id} style={s.story} onPress={() => setStory(st)}>
                <View style={[s.ring, { backgroundColor: st.color }]}><Text style={s.ringText}>{st.author.charAt(0)}</Text></View>
                <Text style={s.storyLabel}>{st.sample ? 'Sample' : st.author}</Text></TouchableOpacity>
            ))}
            <TouchableOpacity style={s.story} onPress={addStory}>
              <View style={[s.ring, { backgroundColor: '#1f1f2a' }]}><Text style={s.ringText}>＋</Text></View>
              <Text style={s.storyLabel}>New</Text></TouchableOpacity>
          </ScrollView>
          <View style={s.feedTabs}>
            {[['posts', '▦ Posts'], ['reels', '▶ Reels'], ['saved', '🔖 Saved']].map(([key, label]) => (
              <TouchableOpacity key={key} onPress={() => setProfileTab(key)} style={[s.feedTab, profileTab === key && s.feedTabOn]}>
                <Text style={[s.feedTabText, profileTab === key && s.feedTabTextOn]}>{label}</Text>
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
              : <Text style={s.muted}>No saved posts yet.</Text>
          ) : (
            <View>
              <View style={s.grid}>
                {me.posts.filter((p) => !p.sample).map((p) => (
                  <View key={p.id} style={[s.gridTile, { backgroundColor: me.profile.color }]}>
                    <Text style={s.gridCaption}>{p.text || 'Photo post'}</Text>
                    <Text style={s.gridCaption}>♥ {p.likes.length} · 💬 {p.comments.length}</Text>
                  </View>
                ))}
              </View>
              {me.posts.filter((p) => !p.sample).map((p) => <PostCard key={p.id} p={p} />)}
            </View>
          )}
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
        {[['home', '⌂', ''], ['reels', '▶', 'Reels'], ['create', '＋', 'Create'],
          ['messages', '✉', 'Messages'], ['profile', '◉', 'Profile']].map(([key, icon, label]) => (
          <TouchableOpacity key={key} style={s.navItem} onPress={() => setTab(key)}
            accessibilityRole="button" accessibilityLabel={label || 'Home'}>
            <Text style={[s.navIcon, tab === key && s.navOn]}>{icon}</Text>
            {!!label && <Text style={[s.navLabel, tab === key && s.navOn]}>{label}</Text>}
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b0b0f' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 14 },
  logoBadge: { width: 38, height: 38, borderRadius: 11, backgroundColor: '#f97316', alignItems: 'center', justifyContent: 'center' },
  logoText: { color: '#fff', fontWeight: '900', fontSize: 21 },
  logoTap: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  logo: { color: '#fff7ed', fontWeight: '900', fontSize: 20 },
  modeBtn: { borderWidth: 1, borderColor: '#2b2b38', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  modeOn: { backgroundColor: '#dc2626', borderColor: '#dc2626' },
  kidsOn: { backgroundColor: '#16a34a', borderColor: '#16a34a' },
  modeText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  page: { padding: 16, paddingBottom: 30 },
  h1: { color: '#fff7ed', fontSize: 27, fontWeight: '900', marginBottom: 6 },
  muted: { color: '#a8a29e', lineHeight: 20 },
  bold: { color: '#fff7ed', fontWeight: '800' },
  card: { backgroundColor: '#17171f', borderWidth: 1, borderColor: '#2b2b38', borderRadius: 18, padding: 14, marginTop: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontWeight: '900', fontSize: 18 },
  bigAvatar: { width: 84, height: 84, borderRadius: 42 },
  bigAvatarText: { color: '#fff', fontWeight: '900', fontSize: 38 },
  art: { borderRadius: 14, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  artText: { color: '#fff', fontSize: 34, fontWeight: '900' },
  artSub: { color: 'rgba(255,255,255,.85)', fontWeight: '800', marginTop: 8, letterSpacing: 2 },
  postText: { color: '#fff7ed', fontSize: 16, lineHeight: 23, marginVertical: 10 },
  act: { color: '#fff7ed', fontWeight: '800', padding: 8 },
  liked: { color: '#fb7185' },
  comment: { color: '#e7e5e4', paddingVertical: 5, lineHeight: 20 },
  input: { backgroundColor: '#1f1f2a', color: '#fff7ed', borderWidth: 1, borderColor: '#2b2b38',
    borderRadius: 12, padding: 12, marginTop: 10 },
  textarea: { minHeight: 110, textAlignVertical: 'top' },
  smallBtn: { backgroundColor: '#1f1f2a', borderWidth: 1, borderColor: '#2b2b38', borderRadius: 999,
    paddingHorizontal: 13, paddingVertical: 8, marginTop: 10 },
  smallBtnText: { color: '#fff7ed', fontWeight: '800', fontSize: 13 },
  bigBtn: { backgroundColor: '#dc2626', borderRadius: 999, padding: 15, alignItems: 'center', marginTop: 16 },
  ghostBtn: { backgroundColor: '#1f1f2a' },
  bigBtnText: { color: '#fff', fontWeight: '900', fontSize: 16 },
  story: { alignItems: 'center', marginRight: 14, width: 72 },
  ring: { width: 62, height: 62, borderRadius: 31, borderWidth: 3, borderColor: '#f97316',
    alignItems: 'center', justifyContent: 'center' },
  ringText: { color: '#fff', fontWeight: '900', fontSize: 24 },
  storyLabel: { color: '#e7e5e4', fontSize: 11, marginTop: 5 },
  reel: { justifyContent: 'center', alignItems: 'center', margin: 12, borderRadius: 22, overflow: 'hidden' },
  reelPlay: { color: 'rgba(255,255,255,.92)', fontSize: 76 },
  reelSample: { color: '#fff', fontWeight: '900', letterSpacing: 2, marginTop: 10 },
  reelMeta: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,.55)', padding: 16 },
  storyViewer: { position: 'absolute', top: 70, left: 14, right: 14, bottom: 90, borderRadius: 22,
    padding: 20, justifyContent: 'center', zIndex: 10 },
  storyBig: { color: '#fff', fontSize: 32, fontWeight: '900', lineHeight: 40, marginVertical: 24 },
  bottomNav: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#2b2b38', backgroundColor: '#0b0b0f', paddingVertical: 8 },
  navItem: { flex: 1, alignItems: 'center', minHeight: 48 },
  navIcon: { color: '#a8a29e', fontSize: 21 },
  navLabel: { color: '#a8a29e', fontSize: 11, fontWeight: '700' },
  navOn: { color: '#f97316' },
  feedTabs: { flexDirection: 'row', gap: 26, borderBottomWidth: 1, borderBottomColor: '#262626', marginBottom: 8 },
  feedTab: { paddingVertical: 11 },
  feedTabOn: { borderBottomWidth: 3, borderBottomColor: '#f97316' },
  feedTabText: { color: '#a8a8a8', fontWeight: '800', fontSize: 16 },
  feedTabTextOn: { color: '#f5f5f5' },
  likeLine: { color: '#f5f5f5', fontWeight: '800', fontSize: 14, marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 3, marginVertical: 12 },
  gridTile: { width: '32.5%', aspectRatio: 1, borderRadius: 4, padding: 10, justifyContent: 'flex-end' },
  gridPlay: { color: '#fff', fontSize: 36, textAlign: 'center' },
  gridCaption: { color: '#fff', fontSize: 11, fontWeight: '700', lineHeight: 15 },
});
