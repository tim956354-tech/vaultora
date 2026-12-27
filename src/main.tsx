import { createRoot } from "react-dom/client";
import { useState, useEffect, lazy, Suspense } from "react";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import "@fontsource-variable/dm-sans";
import "./style.css";
import { api, qc, problem, HttpError, type User } from "./api";
const DemoBar = lazy(() =>
  import("./demo/Bar").then((m) => ({ default: m.DemoBar })),
);
const Workspace = lazy(() => import("./Workspace"));
const schema = z.object({
  email: z.email(),
  password: z.string().min(12).max(128),
  name: z.string().trim().max(64).optional(),
});
function Auth() {
  const [signup, set] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), shouldUnregister: true });
  const { data } = useQuery({
    queryKey: ["config"],
    queryFn: () => api<{ demo: boolean }>("config"),
  });
  const [waiting, wait] = useState(false);
  async function login(values?: z.infer<typeof schema>) {
    wait(true);
    try {
      await api(
        "auth/" + (!values ? "demo" : signup ? "register" : "login"),
        values || {},
      );
      qc.removeQueries({
        predicate: (q) => q.queryKey[0] !== "me" && q.queryKey[0] !== "config",
      });
      await qc.invalidateQueries({ queryKey: ["me"] });
    } catch (e) {
      problem(e);
    } finally {
      wait(false);
    }
  }
  return (
    <main className="gate">
      <form onSubmit={handleSubmit((v) => login(v))}>
        <img
          width="44"
          height="44"
          src={import.meta.env.BASE_URL + "logo.svg"}
          alt=""
        />
        <h1>{document.title}</h1>
        {signup && (
          <label>
            Full name
            <input required autoComplete="name" {...register("name")} />
          </label>
        )}
        <label>
          Email
          <input
            type="email"
            required
            autoComplete="email"
            {...register("email")}
          />
        </label>
        <label>
          Password
          <input
            type="password"
            required
            autoComplete={signup ? "new-password" : "current-password"}
            placeholder="12 characters or more"
            {...register("password")}
          />
        </label>
        <span role="alert">{Object.values(errors)[0]?.message}</span>
        <button className="primary" disabled={waiting || isSubmitting}>
          {signup ? "Register" : "Sign in"}
        </button>
        {document.title !== "Orderly" && (
          <button type="button" onClick={() => set(!signup)}>
            {signup ? "Back to sign in" : "Create account"}
          </button>
        )}
        {data?.demo && (
          <button
            className="demo"
            disabled={waiting}
            type="button"
            onClick={() => login()}
          >
            Explore demo
          </button>
        )}
      </form>
    </main>
  );
}
function Home() {
  useEffect(() => {
    if (import.meta.env.MODE !== "pages") return;
    let active = true;
    void import("./demo/store").then(({ changes }) => {
      if (active && changes)
        changes.onmessage = (e) => {
          if (e.data === "reset") location.replace(import.meta.env.BASE_URL);
          else void qc.invalidateQueries();
        };
    });
    return () => {
      active = false;
    };
  }, []);
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      try {
        return await api<User>("me");
      } catch (e) {
        if (e instanceof HttpError && e.status === 401) return null;
        throw e;
      }
    },
  });
  if (isPending) return <div className="skeleton">Loading…</div>;
  if (error && !data)
    return <button onClick={() => refetch()}>Cannot connect. Retry</button>;
  return data ? <Workspace me={data} /> : <Auth />;
}
function Notice() {
  const [text, set] = useState("");
  useEffect(() => {
    let timer: number;
    function notify(e: Event) {
      set((e as CustomEvent).detail);
      clearTimeout(timer);
      timer = window.setTimeout(() => set(""), 3800);
    }
    window.addEventListener("notice", notify);
    window.addEventListener("unhandledrejection", onError);
    function onError(e: PromiseRejectionEvent) {
      problem(e.reason);
    }
    return () => {
      clearTimeout(timer);
      window.removeEventListener("notice", notify);
      window.removeEventListener("unhandledrejection", onError);
    };
  }, []);
  return (
    <div aria-live="polite" className="toast">
      {text}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={qc}>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Suspense fallback={<div className="skeleton">Loading…</div>}>
        {import.meta.env.MODE === "pages" && <DemoBar />}
        <Routes>
          <Route path="*" element={<Home />} />
        </Routes>
      </Suspense>
      <Notice />
    </BrowserRouter>
  </QueryClientProvider>,
);
