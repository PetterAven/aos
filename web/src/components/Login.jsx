import React, { useEffect, useRef, useState } from "react";
import { Logo } from "./Logo";

export function Login({ onLogin, busy, error }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [validation, setValidation] = useState("");
  const emailRef = useRef(null);

  useEffect(() => { emailRef.current?.focus(); }, []);

  function submit(event) {
    event.preventDefault();
    setValidation("");
    if (!email.trim()) {
      setValidation("Ingresa tu correo electrónico.");
      emailRef.current?.focus();
      return;
    }
    if (!password) {
      setValidation("Ingresa tu contraseña.");
      return;
    }
    onLogin(email.trim(), password);
  }

  return (
    <main className="login-shell">
      <section className="login-card" aria-labelledby="login-title">
        <Logo />
        <p className="eyebrow">GESTIÓN COMERCIAL</p>
        <h1 id="login-title">Bienvenido a Omnimex</h1>
        <p className="muted">Ingresa con tu cuenta de Administrador, Vendedor o Consultor.</p>
        <form onSubmit={submit} noValidate>
          <label htmlFor="login-email">Correo electrónico
            <input ref={emailRef} id="login-email" name="email" type="email" autoComplete="username" inputMode="email" value={email} onChange={(event) => setEmail(event.target.value)} aria-describedby="login-help" required />
          </label>
          <label htmlFor="login-password">Contraseña
            <span className="password-field">
              <input id="login-password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
              <button type="button" className="password-toggle" aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>
                {showPassword ? "Ocultar" : "Mostrar"}
              </button>
            </span>
          </label>
          <p id="login-help" className="field-help">Usa la cuenta asignada por tu administrador.</p>
          {(validation || error) && <p className="notice error" role="alert" aria-live="assertive">{validation || error}</p>}
          <button className="primary full" type="submit" disabled={busy}>{busy ? "Validando..." : "Entrar"}</button>
        </form>
      </section>
    </main>
  );
}
