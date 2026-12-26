import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CircleAlert,
  Disc3,
  Globe,
  Heart,
  ListMusic,
  Loader2,
  Music,
  Pause,
  Play,
  Plus,
  Radio,
  Repeat,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
  Waves,
} from 'lucide-react';
import type { SaasApiClient } from '../../services/saasApi';
import { storeMusicEngine, type PlayerState, type StoreTrack } from '../../services/ambientAudioEngine';

const LIKED_STORAGE_KEY = 'rawsonic_liked_tracks_v1';

export function StoreMusicPlayerStudio({ api, tenantSlug }: { api: SaasApiClient; tenantSlug: string }) {
  const [playlists, setPlaylists] = useState<any[]>([]);
  const [tracks, setTracks] = useState<StoreTrack[]>([]);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>('__all__');
  const [searchQuery, setSearchQuery] = useState('');
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(true);
  const [likedIds, setLikedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(`${LIKED_STORAGE_KEY}:${tenantSlug}`);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [player, setPlayer] = useState<PlayerState>(storeMusicEngine.getState());
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Online Music & Live Radio Search (YouTube Music InnerTube Full Track + Radio Browser + iTunes — Zero API Key)
  const [onlineQuery, setOnlineQuery] = useState('');
  const [onlineKind, setOnlineKind] = useState<'all' | 'ytmusic' | 'song' | 'radio'>('ytmusic');
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [onlineResults, setOnlineResults] = useState<any[]>([]);
  const [onlineSearched, setOnlineSearched] = useState(false);

  const runOnlineSearch = async (queryOverride?: string, kindOverride?: 'all' | 'ytmusic' | 'song' | 'radio') => {
    const q = (queryOverride ?? onlineQuery).trim();
    const k = kindOverride ?? onlineKind;
    if (q.length < 2) {
      setError('Masukkan minimal 2 karakter untuk mencari lagu atau radio online.');
      return;
    }
    setError(null);
    setOnlineLoading(true);
    setOnlineSearched(true);
    try {
      const res = await api.musicSearch(q, k);
      setOnlineResults(res.results || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mencari musik online.');
    } finally {
      setOnlineLoading(false);
    }
  };

  const handleSaveOnlineToPlaylist = async (item: any) => {
    const targetPl = selectedPlaylistId.startsWith('__') ? playlists[0]?.id : selectedPlaylistId;
    if (!targetPl) {
      setError('Buat minimal 1 playlist dulu untuk menyimpan lagu.');
      return;
    }
    setError(null);
    try {
      await api.createMusicTrack({
        playlistId: targetPl,
        title: item.title,
        artist: item.artist,
        sourceType: 'stream_url',
        audioUrl: item.audioUrl,
      });
      setNotice(`"${item.title}" disimpan ke playlist!`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan lagu ke playlist.');
    }
  };

  const [plForm, setPlForm] = useState({ name: '', daypart: 'all', description: '' });
  const [trackForm, setTrackForm] = useState({
    title: '',
    artist: '',
    sourceType: 'stream_url' as 'stream_url' | 'ambient_synth',
    audioUrl: '',
    synthPreset: 'lofi_cafe',
  });

  useEffect(() => storeMusicEngine.subscribe(setPlayer), []);

  const toggleLike = (id: string) => {
    setLikedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(`${LIKED_STORAGE_KEY}:${tenantSlug}`, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const load = async () => {
    setError(null);
    try {
      const res = await api.musicLibrary();
      setPlaylists(res.playlists || []);
      setTracks((res.tracks || []) as StoreTrack[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load RAW SONIC library.');
    }
  };

  useEffect(() => {
    void load();
  }, [tenantSlug]);

  const visibleTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tracks.filter((t) => {
      if (selectedPlaylistId === '__liked__' && !likedIds.includes(t.id)) return false;
      if (selectedPlaylistId === '__streams__' && t.source_type !== 'stream_url') return false;
      if (
        selectedPlaylistId !== '__all__' &&
        selectedPlaylistId !== '__liked__' &&
        selectedPlaylistId !== '__streams__' &&
        t.playlist_id !== selectedPlaylistId
      ) {
        return false;
      }
      if (q) {
        return (
          t.title.toLowerCase().includes(q) ||
          (t.artist || '').toLowerCase().includes(q) ||
          (t.synth_preset || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [tracks, selectedPlaylistId, likedIds, searchQuery]);

  const handleStep = (delta: number) => {
    if (visibleTracks.length === 0) return;
    if (shuffle && visibleTracks.length > 1) {
      const randomIdx = Math.floor(Math.random() * visibleTracks.length);
      storeMusicEngine.play(visibleTracks[randomIdx]);
      return;
    }
    const idx = visibleTracks.findIndex((t) => t.id === player.track?.id);
    const nextIdx =
      idx < 0
        ? 0
        : repeat
        ? (idx + delta + visibleTracks.length) % visibleTracks.length
        : Math.max(0, Math.min(visibleTracks.length - 1, idx + delta));
    storeMusicEngine.play(visibleTracks[nextIdx]);
  };

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.createMusicPlaylist(plForm);
      setPlForm({ name: '', daypart: 'all', description: '' });
      setSelectedPlaylistId(res.playlist.id);
      setNotice(`Playlist "${res.playlist.name}" ditambahkan ke RAW SONIC.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat playlist.');
    }
  };

  const targetPlaylistId =
    selectedPlaylistId.startsWith('__') ? playlists[0]?.id || '' : selectedPlaylistId;

  const handleAddTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetPlaylistId) {
      setError('Buat minimal 1 playlist terlebih dahulu.');
      return;
    }
    setError(null);
    try {
      await api.createMusicTrack({ ...trackForm, playlistId: targetPlaylistId });
      setTrackForm({ title: '', artist: '', sourceType: 'stream_url', audioUrl: '', synthPreset: 'lofi_cafe' });
      setNotice('Track berhasil ditambahkan ke RAW SONIC Library.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambahkan track.');
    }
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="koji-saas-badge bg-[#1A3A24] text-white">RAW OS MUSIC</span>
            <span className="koji-saas-badge bg-white/75 text-[#2E3F30] border-white">
              YouTube Music Engine · Full Track &amp; Live Radio
            </span>
          </div>
          <h1 className="text-2xl sm:text-[28px] font-extrabold text-[#16281B] mt-1.5 tracking-tight">
            RAW OS Music — Audio &amp; Ambience
          </h1>
          <p className="text-xs sm:text-sm text-[#5A6A5C] mt-0.5">
            Pemutar musik outlet terintegrasi RAW DIGITAL TECH. Cari &amp; putar lagu penuh dari YouTube Music, radio live 24/7, atau soundscape kafe bebas royalti — tetap menyala saat berpindah ke POS, KDS, dan Dashboard.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-[#5A6A5C] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            className="koji-saas-input pl-9 text-xs"
            placeholder="Cari lagu, artis, atau mood..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {(error || player.error) && (
        <div className="koji-saas-card p-3 border-red-200 bg-red-50 text-red-700 text-xs flex items-center gap-2">
          <CircleAlert className="w-4 h-4 shrink-0" />
          <span>{error || player.error}</span>
        </div>
      )}
      {notice && (
        <div className="koji-saas-card p-3 border-emerald-200 bg-emerald-50 text-emerald-800 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Now Playing Liquid Glass Deck */}
      <div className="rounded-[26px] p-6 bg-gradient-to-br from-[#13291A] via-[#213F2B] to-[#4A6345] text-white shadow-[0_22px_50px_-18px_rgba(20,45,28,0.65)] border border-white/25 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-center gap-4 min-w-0">
          {player.track?.artwork_url ? (
            <img
              src={player.track.artwork_url}
              alt={player.track.title}
              className="w-16 h-16 rounded-2xl object-cover border border-white/30 shadow-lg shrink-0"
            />
          ) : (
            <div
              className={`w-16 h-16 rounded-2xl bg-gradient-to-br from-[#596B42] to-[#1A3A24] border border-white/30 shadow-lg flex items-center justify-center shrink-0 ${
                player.playing ? 'animate-spin' : ''
              }`}
              style={{ animationDuration: '10s' }}
            >
              <Disc3 className="w-8 h-8 text-[#E5ECE3]" />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase tracking-[0.18em] text-[#A6B392] font-extrabold">
                RAW OS MUSIC · {player.ytVideoId ? 'YOUTUBE FULL' : 'DECK'} · {player.playing ? 'ON AIR' : 'STANDBY'}
              </span>
              {player.playing && <Waves className="w-3.5 h-3.5 text-[#A6B392] animate-pulse" />}
            </div>
            <div className="text-lg sm:text-xl font-extrabold truncate mt-0.5">
              {player.track?.title || 'Pilih track di bawah untuk memutar musik outlet'}
            </div>
            <div className="text-xs text-white/75 truncate">
              {player.track?.artist || 'RAW OS Music · YouTube Music, Radio Live 24/7 & Royalty-Free Ambience'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShuffle((v) => !v)}
            className={`w-9 h-9 rounded-full border flex items-center justify-center transition ${
              shuffle ? 'bg-[#A6B392] text-[#13291A] border-white' : 'bg-white/10 text-white/80 border-white/20 hover:bg-white/20'
            }`}
            title="Shuffle"
          >
            <Shuffle className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleStep(-1)}
            className="w-9 h-9 rounded-full bg-white/15 border border-white/25 flex items-center justify-center hover:bg-white/25"
            title="Previous track"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (player.track) storeMusicEngine.toggle();
              else if (visibleTracks[0]) storeMusicEngine.play(visibleTracks[0]);
            }}
            className="w-12 h-12 rounded-full bg-white text-[#1A3A24] flex items-center justify-center shadow-lg hover:scale-105 transition"
            title={player.playing ? 'Pause' : 'Play'}
          >
            {player.playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => handleStep(1)}
            className="w-9 h-9 rounded-full bg-white/15 border border-white/25 flex items-center justify-center hover:bg-white/25"
            title="Next track"
          >
            <SkipForward className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setRepeat((v) => !v)}
            className={`w-9 h-9 rounded-full border flex items-center justify-center transition ${
              repeat ? 'bg-[#A6B392] text-[#13291A] border-white' : 'bg-white/10 text-white/80 border-white/20 hover:bg-white/20'
            }`}
            title="Repeat playlist"
          >
            <Repeat className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2 bg-black/25 border border-white/15 rounded-full px-3 py-1.5 ml-1">
            <Volume2 className="w-4 h-4 text-[#A6B392]" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={player.volume}
              onChange={(e) => storeMusicEngine.setVolume(Number(e.target.value))}
              className="w-24 accent-[#A6B392]"
            />
          </div>
        </div>
      </div>

      {/* ONLINE MUSIC & LIVE RADIO SEARCH (RAW SONIC / RAW MUSIK) */}
      <div className="koji-saas-card p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#16281B]">
            <Globe className="w-4 h-4 text-[#596B42]" />
            <span>Cari Musik Online &amp; Radio Live 24/7</span>
          </div>
          <span className="koji-saas-badge bg-emerald-50 text-emerald-800 text-[10px]">
            Gratis · Tanpa API Key
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runOnlineSearch();
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#5A6A5C] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              className="koji-saas-input pl-10 text-xs"
              placeholder='Cari lagu, artis, atau radio (mis. "lofi cafe", "jazz", "acoustic", "tulus")...'
              value={onlineQuery}
              onChange={(e) => setOnlineQuery(e.target.value)}
            />
          </div>
          <button
            type="submit"
            disabled={onlineLoading}
            className="koji-saas-btn-primary px-5 py-2 text-xs inline-flex items-center justify-center gap-1.5 shrink-0"
          >
            {onlineLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            Cari Online
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-1.5">
          {([
            ['ytmusic', 'YouTube Music (Full)'],
            ['all', 'Semua Sumber'],
            ['radio', 'Radio Live 24/7'],
            ['song', 'Preview iTunes'],
          ] as const).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setOnlineKind(k);
                if (onlineQuery.trim().length >= 2) void runOnlineSearch(onlineQuery, k);
              }}
              className={`koji-pill-tab text-[11px] py-1 px-3 ${onlineKind === k ? 'is-active' : ''}`}
            >
              {label}
            </button>
          ))}
          <span className="text-[10px] text-[#5A6A5C] mx-1">Mood cepat:</span>
          {['lofi cafe', 'jazz instrumental', 'bossa nova', 'indo chill', 'pop akustik', 'k-indie'].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setOnlineQuery(preset);
                void runOnlineSearch(preset, onlineKind);
              }}
              className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-white/75 border border-white text-[#2E3F30] hover:bg-white cursor-pointer"
            >
              {preset}
            </button>
          ))}
        </div>

        {onlineSearched && (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {onlineLoading ? (
              <div className="p-6 text-center text-xs text-[#5A6A5C]">Mencari lagu &amp; stasiun radio online...</div>
            ) : onlineResults.length === 0 ? (
              <div className="p-5 text-center text-xs text-[#5A6A5C] rounded-2xl bg-white/60 border border-white">
                Tidak ada hasil ditemukan untuk &ldquo;{onlineQuery}&rdquo;. Coba kata kunci lain (mis. &ldquo;jazz&rdquo; atau &ldquo;lofi&rdquo;).
              </div>
            ) : (
              onlineResults.map((item) => {
                const asTrack: StoreTrack = {
                  id: item.id,
                  playlist_id: '__online__',
                  title: item.title,
                  artist: item.artist,
                  source_type: 'stream_url',
                  audio_url: item.audioUrl,
                  synth_preset: 'lofi_cafe',
                  artwork_url: item.artworkUrl || '',
                };
                const isPlayingThis = player.track?.id === item.id && player.playing;
                return (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-2xl bg-white/75 border border-white flex items-center justify-between gap-3 hover:bg-white transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {item.artworkUrl ? (
                        <img src={item.artworkUrl} alt={item.title} className="w-10 h-10 rounded-xl object-cover shrink-0 border border-white" />
                      ) : (
                        <div className="w-10 h-10 rounded-xl bg-[#1A3A24] text-white flex items-center justify-center shrink-0">
                          {item.kind === 'live_radio' ? <Radio className="w-4 h-4" /> : <Music className="w-4 h-4" />}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#16281B] truncate">{item.title}</div>
                        <div className="text-[11px] text-[#5A6A5C] truncate flex items-center gap-1.5">
                          <span className="truncate">{item.artist}{item.durationLabel ? ` · ${item.durationLabel}` : ''}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold shrink-0 ${
                              item.kind === 'youtube_music'
                                ? 'bg-red-100 text-red-700'
                                : item.kind === 'live_radio'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-[#EEF2EC] text-[#34432D]'
                            }`}
                          >
                            {item.kind === 'youtube_music'
                              ? 'FULL · YT'
                              : item.kind === 'live_radio'
                              ? 'LIVE RADIO'
                              : 'PREVIEW'}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => (isPlayingThis ? storeMusicEngine.toggle() : storeMusicEngine.play(asTrack))}
                        className="koji-saas-btn-primary px-3 py-1.5 text-[11px] inline-flex items-center gap-1"
                      >
                        {isPlayingThis ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                        {isPlayingThis ? 'Pause' : 'Putar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveOnlineToPlaylist(item)}
                        className="koji-saas-btn-secondary px-2.5 py-1.5 text-[11px] inline-flex items-center gap-1"
                        title="Simpan ke playlist outlet"
                      >
                        <Plus className="w-3 h-3" />
                        Simpan
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Quick Smart Library Chips (RAW SONIC / Metrolist-style library shortcuts) */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: '__all__', label: `Semua Lagu (${tracks.length})`, icon: Music },
          { id: '__liked__', label: `Favorit (${likedIds.length})`, icon: Heart },
          {
            id: '__streams__',
            label: `Stream & MP3 (${tracks.filter((t) => t.source_type === 'stream_url').length})`,
            icon: Radio,
          },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSelectedPlaylistId(id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition border ${
              selectedPlaylistId === id
                ? 'bg-[#1A3A24] text-white border-[#1A3A24] shadow-sm'
                : 'bg-white/75 text-[#2E3F30] border-white hover:bg-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Playlists Sidebar */}
        <div className="koji-saas-card p-5 lg:col-span-4 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[#16281B]">
            <ListMusic className="w-4 h-4 text-[#596B42]" />
            <span>RAW SONIC Playlists ({playlists.length})</span>
          </div>
          <div className="space-y-2">
            {playlists.map((pl) => (
              <div
                key={pl.id}
                onClick={() => setSelectedPlaylistId(pl.id)}
                className={`p-3 rounded-2xl cursor-pointer flex items-center justify-between gap-2 transition border ${
                  selectedPlaylistId === pl.id
                    ? 'bg-[#1A3A24] text-white border-[#1A3A24] shadow-sm'
                    : 'bg-white/65 border-white hover:bg-white'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{pl.name}</div>
                  <div
                    className={`text-[10px] uppercase tracking-wider mt-0.5 ${
                      selectedPlaylistId === pl.id ? 'text-[#A6B392]' : 'text-[#5A6A5C]'
                    }`}
                  >
                    Daypart: {pl.daypart}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void api.deleteMusicPlaylist(pl.id).then(() => load());
                  }}
                  className="p-1 rounded-full opacity-70 hover:opacity-100"
                  title="Hapus playlist"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleCreatePlaylist} className="space-y-2 pt-3 border-t border-[#DCE0DC]">
            <div className="text-xs font-bold text-[#16281B]">Buat Playlist Baru</div>
            <input
              required
              className="koji-saas-input text-xs"
              placeholder="Nama playlist (mis. Weekend Brunch)"
              value={plForm.name}
              onChange={(e) => setPlForm({ ...plForm, name: e.target.value })}
            />
            <select
              className="koji-saas-input text-xs"
              value={plForm.daypart}
              onChange={(e) => setPlForm({ ...plForm, daypart: e.target.value })}
            >
              <option value="all">Sepanjang Hari</option>
              <option value="morning">Pagi (07:00 - 11:00)</option>
              <option value="afternoon">Siang (11:00 - 17:00)</option>
              <option value="evening">Malam (17:00 - 23:00)</option>
            </select>
            <button type="submit" className="koji-saas-btn-secondary w-full py-2 text-xs">
              + Tambah Playlist
            </button>
          </form>
        </div>

        {/* Tracks & Add Track */}
        <div className="koji-saas-card p-5 lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-[#16281B]">
              <Music className="w-4 h-4 text-[#596B42]" />
              <span>Daftar Lagu ({visibleTracks.length})</span>
            </div>
            {visibleTracks.length > 0 && (
              <button
                type="button"
                onClick={() => storeMusicEngine.play(visibleTracks[0])}
                className="koji-saas-btn-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" />
                Putar Semua
              </button>
            )}
          </div>

          <div className="space-y-2">
            {visibleTracks.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#5A6A5C] rounded-2xl bg-white/55 border border-white">
                Belum ada lagu di filter ini. Tambahkan URL MP3/radio stream atau ambience synth di bawah.
              </div>
            ) : (
              visibleTracks.map((tr) => {
                const isCurrent = player.track?.id === tr.id;
                const isLiked = likedIds.includes(tr.id);
                return (
                  <div
                    key={tr.id}
                    className={`p-3 rounded-2xl flex items-center justify-between gap-3 border transition ${
                      isCurrent ? 'bg-[#596B42]/15 border-[#596B42]/45 shadow-xs' : 'bg-white/65 border-white hover:bg-white/85'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => (isCurrent ? storeMusicEngine.toggle() : storeMusicEngine.play(tr))}
                        className="w-9 h-9 rounded-full bg-[#1A3A24] text-white flex items-center justify-center shrink-0 hover:scale-105 transition"
                      >
                        {isCurrent && player.playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                      </button>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#16281B] truncate">{tr.title}</div>
                        <div className="text-[11px] text-[#5A6A5C] truncate">
                          {tr.artist} ·{' '}
                          {tr.source_type === 'ambient_synth'
                            ? `RAW SONIC Ambience (${tr.synth_preset})`
                            : 'Custom Audio / Stream URL'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleLike(tr.id)}
                        className={`p-1.5 rounded-full transition ${
                          isLiked ? 'text-rose-600 bg-rose-50' : 'text-[#5A6A5C] hover:bg-white'
                        }`}
                        title="Favoritkan"
                      >
                        <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => void api.deleteMusicTrack(tr.id).then(() => load())}
                        className="p-1.5 rounded-full text-red-600 hover:bg-red-50"
                        title="Hapus lagu"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Add Track Form */}
          <form onSubmit={handleAddTrack} className="p-4 rounded-2xl bg-white/65 border border-white space-y-2.5">
            <div className="text-xs font-bold text-[#16281B] inline-flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-[#596B42]" />
              Tambah Lagu ke RAW SONIC (MP3 / Internet Radio URL atau Ambience Bebas Royalti)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                required
                className="koji-saas-input text-xs"
                placeholder="Judul lagu / channel"
                value={trackForm.title}
                onChange={(e) => setTrackForm({ ...trackForm, title: e.target.value })}
              />
              <input
                className="koji-saas-input text-xs"
                placeholder="Artis / Sumber"
                value={trackForm.artist}
                onChange={(e) => setTrackForm({ ...trackForm, artist: e.target.value })}
              />
              <select
                className="koji-saas-input text-xs"
                value={trackForm.sourceType}
                onChange={(e) => setTrackForm({ ...trackForm, sourceType: e.target.value as any })}
              >
                <option value="stream_url">Direct Audio / Stream URL (MP3/OGG/Radio)</option>
                <option value="ambient_synth">RAW SONIC Ambience Synth (Bebas Royalti)</option>
              </select>
              {trackForm.sourceType === 'stream_url' ? (
                <input
                  required
                  className="koji-saas-input text-xs"
                  placeholder="https://.../track.mp3 atau /files/..."
                  value={trackForm.audioUrl}
                  onChange={(e) => setTrackForm({ ...trackForm, audioUrl: e.target.value })}
                />
              ) : (
                <select
                  className="koji-saas-input text-xs"
                  value={trackForm.synthPreset}
                  onChange={(e) => setTrackForm({ ...trackForm, synthPreset: e.target.value })}
                >
                  <option value="lofi_cafe">Lo-Fi Coffeehouse Chords</option>
                  <option value="morning_breeze">Morning Acoustic Rhodes</option>
                  <option value="rainy_cafe">Rainy Window Chill</option>
                  <option value="evening_jazz">Evening Lounge Pad</option>
                </select>
              )}
            </div>
            <button type="submit" className="koji-saas-btn-primary px-4 py-2 text-xs">
              + Simpan ke RAW SONIC
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
