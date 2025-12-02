import React, {useMemo, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {IDKitWidget, type ISuccessResult} from '@worldcoin/idkit';

type SessionResponse = {
  sessionId: string;
  token: string;
  scopes: string[];
  expiresAt: string;
};

function App() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const config = useMemo(() => {
    const appId = import.meta.env.VITE_WORLD_APP_ID ?? 'app_staging_abc123';
    const action = import.meta.env.VITE_WORLD_ACTION_ID ?? 'mcp-access';
    const verificationLevel = (import.meta.env.VITE_WORLD_VERIFICATION_LEVEL ?? 'orb') as ISuccessResult['verification_level'];
    const serverUrl = import.meta.env.VITE_SERVER_URL ?? 'http://localhost:3000';
    const signal = import.meta.env.VITE_WORLD_SIGNAL ?? 'mcp';
    return {appId, action, verificationLevel, serverUrl, signal};
  }, []);

  const requestSession = async (proof: ISuccessResult) => {
    setLoading(true);
    setError(null);
    try {
      const appId = config.appId;
      const actionId = config.action;
      const nullifierHash = proof.nullifier_hash;
      const merkleRoot = proof.merkle_root;
      const verificationLevel = proof.verification_level ?? config.verificationLevel;

      const res = await fetch(`${config.serverUrl}/session`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          proof: {
            appId,
            actionId,
            nullifierHash,
            merkleRoot,
            proof: proof.proof,
            verificationLevel,
            signal: config.signal
          },
          requestedScopes: ['tools.echo', 'tools.advanced']
        })
      });

      if (!res.ok) {
        const {error: message} = await res.json().catch(() => ({error: res.statusText}));
        throw new Error(message ?? 'Failed to create session');
      }

      const data = (await res.json()) as SessionResponse;
      setSession(data);
    } catch (err) {
      setSession(null);
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.page}>
      <div style={styles.card}>
        <h1 style={styles.title}>World ID → MCP Session</h1>
        <p style={styles.muted}>
          Generate a World ID proof with IDKit, exchange it for an MCP session, then hand the
          session to your agent (Claude Desktop, etc).
        </p>
        <div style={styles.row}>
          <div>
            <div style={styles.label}>App ID</div>
            <code style={styles.code}>{config.appId}</code>
          </div>
          <div>
            <div style={styles.label}>Action ID</div>
            <code style={styles.code}>{config.action}</code>
          </div>
          <div>
            <div style={styles.label}>Verification</div>
            <code style={styles.code}>{config.verificationLevel}</code>
          </div>
        </div>

        <div style={{marginTop: 16}}>
          <IDKitWidget
            app_id={config.appId}
            action={config.action}
            verification_level={config.verificationLevel}
            onSuccess={requestSession}
            handleVerify={() => Promise.resolve()} // handled server-side
            signal={config.signal}
          />
        </div>

        {loading && <p style={styles.muted}>Creating session…</p>}
        {error && <p style={{color: '#c1121f'}}>⚠️ {error}</p>}
        {session && (
          <div style={styles.sessionBox}>
            <div style={styles.label}>Session ID</div>
            <code style={styles.code}>{session.sessionId}</code>
            <div style={styles.label}>Scopes</div>
            <code style={styles.code}>{session.scopes.join(', ')}</code>
            <div style={styles.label}>Token (JWT)</div>
            <code style={styles.code}>{session.token}</code>
            <div style={styles.label}>Expires</div>
            <code style={styles.code}>{session.expiresAt}</code>
            <p style={styles.mutedSmall}>Paste sessionId into your MCP client; include token if you add JWT validation on client side.</p>
          </div>
        )}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background:
      'radial-gradient(circle at 20% 20%, #e8f7ff 0, #f7fbff 25%, #ffffff 45%), radial-gradient(circle at 80% 0%, #eef4ff 0, #ffffff 40%)',
    padding: 24
  },
  card: {
    width: 'min(900px, 100%)',
    background: '#fff',
    border: '1px solid #e5e7eb',
    borderRadius: 12,
    padding: 24,
    boxShadow: '0 10px 30px rgba(15, 23, 42, 0.08)'
  },
  title: {margin: 0, fontSize: 24, fontWeight: 700, color: '#0f172a'},
  muted: {color: '#475569', marginTop: 8},
  mutedSmall: {color: '#64748b', marginTop: 8, fontSize: 12},
  row: {display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginTop: 16},
  label: {fontSize: 12, color: '#6b7280', marginTop: 8},
  code: {
    display: 'block',
    background: '#f8fafc',
    border: '1px solid #e2e8f0',
    borderRadius: 8,
    padding: '8px 10px',
    wordBreak: 'break-all',
    color: '#0f172a'
  },
  sessionBox: {
    marginTop: 16,
    background: '#f9fafb',
    borderRadius: 10,
    border: '1px solid #e5e7eb',
    padding: 12
  }
};

createRoot(document.getElementById('root')!).render(<App />);
