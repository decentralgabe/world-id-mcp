import React, {useEffect, useMemo, useState} from 'react';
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
  const [echoLoading, setEchoLoading] = useState(false);
  const [advancedLoading, setAdvancedLoading] = useState(false);
  const [echoMessage, setEchoMessage] = useState('Hello from web demo');
  const [operationName, setOperationName] = useState('sensitive-op');
  const [echoResult, setEchoResult] = useState<any | null>(null);
  const [advancedResult, setAdvancedResult] = useState<any | null>(null);

  const config = useMemo(() => {
    const serverUrl = import.meta.env.VITE_SERVER_URL ?? 'http://localhost:3000';
    const signal = crypto.randomUUID();
    return {serverUrl, signal};
  }, []);

  const [remoteConfig, setRemoteConfig] = useState<{
    appId: string;
    actionId: string;
    verificationLevel: ISuccessResult['verification_level'];
  } | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch(`${config.serverUrl}/config`);
        if (!res.ok) throw new Error(`Config fetch failed: ${res.status}`);
        const data = await res.json();
        setRemoteConfig({
          appId: data.appId,
          actionId: data.actionId,
          verificationLevel: data.verificationLevel
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load config');
      }
    };
    void load();
  }, [config.serverUrl]);

  const requestSession = async (proof: ISuccessResult) => {
    setLoading(true);
    setError(null);
    try {
      if (!remoteConfig) throw new Error('Config not loaded');
      const appId = remoteConfig.appId;
      const actionId = remoteConfig.actionId;
      const nullifierHash = proof.nullifier_hash;
      const merkleRoot = proof.merkle_root;
      const verificationLevel = proof.verification_level ?? remoteConfig.verificationLevel;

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
        const text = await res.text();
        let message: string | undefined;
        try {
          const parsed = JSON.parse(text);
          message = parsed.error ?? parsed.detail ?? parsed.message;
        } catch {
          message = text;
        }
        throw new Error(message || `Failed to create session (status ${res.status})`);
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
        {!remoteConfig ? (
          <p style={{color: '#c1121f', marginTop: 12}}>Loading config from server...</p>
        ) : (
          <div style={styles.row}>
            <div>
              <div style={styles.label}>App ID</div>
              <code style={styles.code}>{remoteConfig.appId}</code>
            </div>
            <div>
              <div style={styles.label}>Action ID</div>
              <code style={styles.code}>{remoteConfig.actionId}</code>
            </div>
            <div>
              <div style={styles.label}>Verification</div>
              <code style={styles.code}>{remoteConfig.verificationLevel}</code>
            </div>
          </div>
        )}

        <div style={{marginTop: 16}}>
          {remoteConfig ? (
            <>
              <IDKitWidget
                app_id={remoteConfig.appId}
                action={remoteConfig.actionId}
                verification_level={remoteConfig.verificationLevel}
                onSuccess={requestSession}
                handleVerify={() => Promise.resolve()} // handled server-side
                signal={config.signal}
              >
                {({open}) => (
                  <button style={styles.button} onClick={open}>
                    Verify with World ID
                  </button>
                )}
              </IDKitWidget>
              <p style={styles.mutedSmall}>
                1) Click the button → IDKit shows a QR / World App prompt. 2) Approve in World App. 3) This page trades the proof for a session.
              </p>
            </>
          ) : null}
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

        {session && (
          <div style={{marginTop: 20}}>
            <h3 style={{marginBottom: 8}}>Call Echo</h3>
            <div style={{display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap'}}>
              <input
                value={echoMessage}
                onChange={(e) => setEchoMessage(e.target.value)}
                style={styles.input}
                placeholder="Echo message"
              />
              <button style={styles.button} disabled={echoLoading} onClick={async () => {
                setEchoLoading(true);
                setEchoResult(null);
                setError(null);
                try {
                  const res = await fetch(`${config.serverUrl}/demo/echo`, {
                    method: 'POST',
                    headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({sessionId: session.sessionId, message: echoMessage})
                  });
                  const data = await res.json();
                  if (!res.ok) throw new Error(data.error || 'Echo failed');
                  setEchoResult(data);
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Echo error');
                } finally {
                  setEchoLoading(false);
                }
              }}>
                {echoLoading ? 'Calling...' : 'Call Echo'}
              </button>
            </div>
            {echoResult && (
              <div style={styles.resultBox}>
                <div style={styles.label}>Echo Result</div>
                <code style={styles.code}>{JSON.stringify(echoResult)}</code>
              </div>
            )}
          </div>
        )}

        {session && (
          <div style={{marginTop: 20}}>
            <h3 style={{marginBottom: 8}}>Advanced Operation (no step-up demo)</h3>
            <div style={{display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap'}}>
              <input
                value={operationName}
                onChange={(e) => setOperationName(e.target.value)}
                style={styles.input}
                placeholder="Operation name"
              />
              <button
                style={styles.button}
                disabled={advancedLoading}
                onClick={async () => {
                  setAdvancedLoading(true);
                  setAdvancedResult(null);
                  setError(null);
                  try {
                    const res = await fetch(`${config.serverUrl}/demo/advanced`, {
                      method: 'POST',
                      headers: {'Content-Type': 'application/json'},
                      body: JSON.stringify({
                        sessionId: session.sessionId,
                        operation: operationName
                      })
                    });
                    const data = await res.json();
                    if (!res.ok) throw new Error(data.error || 'Advanced op failed');
                    setAdvancedResult(data);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Advanced op error');
                  } finally {
                    setAdvancedLoading(false);
                  }
                }}
              >
                {advancedLoading ? 'Running...' : 'Run Advanced'}
              </button>
            </div>
            {advancedResult && (
              <div style={styles.resultBox}>
                <div style={styles.label}>Advanced Result</div>
                <code style={styles.code}>{JSON.stringify(advancedResult)}</code>
              </div>
            )}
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
  },
  button: {
    padding: '12px 16px',
    background: '#111827',
    color: '#fff',
    border: '1px solid #0f172a',
    borderRadius: 10,
    cursor: 'pointer',
    fontSize: 15,
    fontWeight: 600,
    boxShadow: '0 8px 18px rgba(15, 23, 42, 0.15)'
  },
  input: {
    padding: '10px 12px',
    borderRadius: 8,
    border: '1px solid #e2e8f0',
    minWidth: '220px'
  },
  resultBox: {
    marginTop: 12,
    background: '#f8fafc',
    borderRadius: 8,
    border: '1px solid #e2e8f0',
    padding: 10
  }
};

createRoot(document.getElementById('root')!).render(<App />);
