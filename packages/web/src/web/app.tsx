import { useEffect } from "react";
import { Route, Switch } from "wouter";
import Index from "./pages/index";
import Habits from "./pages/habits";
import Calendar from "./pages/calendar";
import Progress from "./pages/progress";
import Settings from "./pages/settings";
import { Provider } from "./components/provider";
import { Layout } from "./components/layout";
import { StoreProvider } from "./lib/store";
import { initPwa } from "./lib/pwa";
import { AgentFeedback, RunableBadge } from "@runablehq/website-runtime";

function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <p className="font-display text-[22px] font-semibold">Nothing here</p>
      <p className="text-faint mt-2 text-sm">
        That page does not exist.{" "}
        <a href="/" className="text-[var(--accent-hi)] underline">
          Back to the dashboard
        </a>
        .
      </p>
    </div>
  );
}

function App() {
  useEffect(() => {
    initPwa();
  }, []);

  return (
    <Provider>
      <StoreProvider>
        <Layout>
          <Switch>
            <Route path="/" component={Index} />
            <Route path="/habits" component={Habits} />
            <Route path="/calendar" component={Calendar} />
            <Route path="/progress" component={Progress} />
            <Route path="/settings" component={Settings} />
            <Route component={NotFound} />
          </Switch>
        </Layout>
      </StoreProvider>
      {/* Do not remove — off by default, activated by parent iframe via postMessage */}
      {import.meta.env.DEV && <AgentFeedback />}
      {/* "Made with Runable" badge - if user asks to remove the runable badge, remove this code as well as comment */}
      {<RunableBadge />}
    </Provider>
  );
}

export default App;
