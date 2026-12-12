import { Alert, Button, IconButton, TextField } from '@mui/material';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import KeyRounded from '@mui/icons-material/KeyRounded';
import LockOutlined from '@mui/icons-material/LockOutlined';
import PublicRounded from '@mui/icons-material/PublicRounded';
import { useState } from 'react';
import type { ArcadeProfile, ProfileAction } from '../api/arcadeApi';
import { arcadeError } from './useArcadeRecords';
import './ArcadeIdentity.css';

interface Props {
  profile: ArcadeProfile;
  update: (action: ProfileAction) => Promise<{ code: string } | void>;
  onBack: () => void;
}

const ArcadeIdentity = ({ profile, update, onBack }: Props) => {
  const [alias, setAlias] = useState(profile.alias ?? '');
  const [code, setCode] = useState('');
  const [secret, setSecret] = useState('');
  const [copied, setCopied] = useState(false);
  const [mode, setMode] = useState<'view' | 'replace' | 'restore'>('view');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const submit = async (action: ProfileAction) => {
    if (pending) return;
    setError('');
    setPending(true);
    try {
      const result = await update(action);
      if (result) {
        setSecret(result.code);
        setCopied(false);
        setMode('view');
      } else onBack();
    } catch (reason) { setError(arcadeError(reason)); }
    finally { setPending(false); }
  };
  const cancel = () => { setError(''); setMode('view'); setCode(''); };
  const copy = async () => {
    try { await navigator.clipboard.writeText(secret); setCopied(true); setError(''); }
    catch { setError('Select the private code and copy it manually.'); }
  };
  const backupRequired = !profile.hasCode && !secret &&
    !!(profile.alias || profile.blocks || profile.snake || profile.wins || profile.draws || profile.losses);

  return <div className="arcade-identity">
    <form onSubmit={event => { event.preventDefault(); void submit({ alias: alias.trim() }); }}>
      <h3>{profile.alias ? <PublicRounded /> : <LockOutlined />}
        {profile.alias ? 'Public leaderboard' : 'Your record is private'}</h3>
      <p>Joining shares your alias and all three game records across rooms. Your poker name stays separate.</p>
      <TextField size="small" autoComplete="off" label="Public alias" value={alias}
        slotProps={{ htmlInput: { maxLength: 24, minLength: 2, spellCheck: false } }}
        onChange={event => setAlias(event.target.value)} />
      <div>
        <Button type="submit" variant="contained"
          disabled={pending || alias.trim().length < 2 || alias.trim() === profile.alias}>
          {profile.alias ? 'Save alias' : 'Join leaderboard'}
        </Button>
        {profile.alias && <Button disabled={pending} onClick={() => void submit({ alias: null })}>Go private</Button>}
      </div>
    </form>
    <section>
      <h3><KeyRounded /> Private code</h3>
      <p>Use this code on another device to share one record. Anyone with it can manage your arcade profile.</p>
      {secret && <>
        <div className="arcade-code">
          <code>{secret}</code>
          <IconButton title="Copy private code" aria-label="Copy private code" onClick={copy}><ContentCopyRounded /></IconButton>
        </div>
        <strong role="status">{copied ? 'Copied. Keep it somewhere safe.' : 'Save it now. It’s shown only once.'}</strong>
      </>}
      {mode === 'view' && <div>
        {!secret && <Button variant="outlined" disabled={pending} onClick={() => profile.hasCode
          ? setMode('replace') : void submit({ createCode: true })}>
          {profile.hasCode ? 'Replace code' : 'Create code'}</Button>}
        <Button disabled={pending} onClick={() => { setError(''); setMode('restore'); }}>Use a code</Button>
      </div>}
      {mode === 'replace' && <>
        <strong>This will invalidate the old code. Linked devices stay connected.</strong>
        <div>
          <Button disabled={pending} variant="outlined" onClick={() => void submit({ createCode: true })}>Replace now</Button>
          <Button onClick={cancel} disabled={pending}>Cancel</Button>
        </div>
      </>}
      {mode === 'restore' && (backupRequired ? <>
        <strong>Save a private code for your current record first so you can switch back later.</strong>
        <div>
          <Button disabled={pending} variant="outlined" onClick={() => void submit({ createCode: true })}>Create code</Button>
          <Button onClick={cancel} disabled={pending}>Cancel</Button>
        </div>
      </> : <form onSubmit={event => { event.preventDefault(); void submit({ code }); }}>
        <TextField type="password" size="small" label="Enter private code" value={code}
          autoComplete="off" slotProps={{ htmlInput: { maxLength: 64, spellCheck: false } }}
          onChange={event => setCode(event.target.value)} />
        <p>Switching ends paused solo games on this browser. Records stay separate.</p>
        <div>
          <Button variant="contained" type="submit" disabled={pending || !code.trim()}>Switch profile</Button>
          <Button onClick={cancel} disabled={pending}>Cancel</Button>
        </div>
      </form>)}
    </section>
    {error && <Alert severity="warning">{error}</Alert>}
  </div>;
};

export default ArcadeIdentity;
