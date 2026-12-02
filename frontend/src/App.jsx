import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth.jsx";
import Elder from "./pages/Elder.jsx";
import Home from "./pages/Home.jsx";
import Join from "./pages/Join.jsx";
import Landing from "./pages/Landing.jsx";
import Login from "./pages/Login.jsx";
import Privacy from "./pages/Privacy.jsx";

const Loading = () => <p className="muted" style={{ textAlign: "center", marginTop: "4rem" }}>Loading…</p>;

function Private({ children }) {
  const { user, checking } = useAuth();
  if (checking) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

/** "/" is the landing page for visitors and the people list once signed in. */
function Root() {
  const { user, checking } = useAuth();
  if (checking) return <Loading />;
  return user ? <Home /> : <Landing />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Root />} />
      <Route path="/login" element={<Login />} />
      <Route path="/join" element={<Join />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/elders/:id/:tab?" element={<Private><Elder /></Private>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
