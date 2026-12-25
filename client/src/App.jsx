import LiveMatch from "./components/LiveMatch";

function App() {
  return (
    <main className="min-h-screen bg-[#111413] p-6 text-white">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8 flex items-center justify-between">
          <h1 className="text-2xl font-bold tracking-tight">
            <span className="text-[#4EDEA3]">Krik</span>buzz
            <span className="ml-2 text-sm font-normal text-gray-400">LIVE</span>
          </h1>

          <span className="text-xs text-gray-400">Cricket, in real time.</span>
        </header>

        <LiveMatch />
      </div>
    </main>
  );
}

export default App;
