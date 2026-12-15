import { useState, useEffect } from "react";
import type { Star, Empire, Ship, ShipDesign } from "./types"
import Starmap from "./starmap"
import StarView from "./StarView"
import EmpireControls from "./empire_controls";
import ShipView from "./ShipView";
import { API_BASE_URL, apiFetch } from "./constants";

function App() {
    const [gameStatus, setGameStatus] = useState<"checking" | "not-created" | "active" | "error">("checking");
    const [gameCheckToken, setGameCheckToken] = useState(0);
    const [gameError, setGameError] = useState<string | null>(null);
    const [isCreatingGame, setIsCreatingGame] = useState(false);
    const [isDeletingGame, setIsDeletingGame] = useState(false);
    const [selectedStar, setSelectedStar] = useState<Star | null>(null);
    const [selectedStarShowsPlanets, setSelectedStarShowsPlanets] = useState(true);
    const [empires, setEmpires] = useState<Empire[]>([])
    const [refreshToken, setRefreshToken] = useState(0)
    const [turn, setTurn] = useState(0)
    const [ships, setShips] = useState<Ship[]>([])
    const [selectedShipName, setSelectedShipName] = useState<string | null>(null)
    const [starmap, setStarmap] = useState<Star[]>([])

    const handleSelectedStar = (star: Star | null, showPlanets = false) => {
        setSelectedStar(star)
        setSelectedStarShowsPlanets(star !== null && showPlanets)
    }

    const clearGameState = () => {
        setSelectedStar(null);
        setSelectedStarShowsPlanets(false);
        setEmpires([]);
        setShips([]);
        setSelectedShipName(null);
        setStarmap([]);
        setTurn(0);
    };

    useEffect(() => {
        let isCancelled = false;
        setGameStatus("checking");

        apiFetch(`${API_BASE_URL}/games/current`)
            .then((response) => {
                if (!response.ok) throw new Error(`Request failed: ${response.status}`);
                return response.json() as Promise<{ exists: boolean }>;
            })
            .then(({ exists }) => {
                if (!isCancelled) {
                    setGameError(null);
                    setGameStatus(exists ? "active" : "not-created");
                }
            })
            .catch((error) => {
                console.error("Error checking for this client's game:", error);
                if (!isCancelled) {
                    setGameError(error instanceof Error ? error.message : "Unable to check for a game");
                    setGameStatus("error");
                }
            });

        return () => {
            isCancelled = true;
        };
    }, [gameCheckToken]);

    useEffect(() => {
        if (gameStatus !== "active") return;
        let isCancelled = false;

        // Fetch empires and starmap together so we can find which star
        // contains the first planet returned by the API.
        Promise.all([
            apiFetch(`${API_BASE_URL}/empires`).then((response) => {
                if (!response.ok) throw new Error(`Request failed: ${response.status}`);
                return response.json();
            }),
            apiFetch(`${API_BASE_URL}/starmap`).then((response) => {
                if (!response.ok) throw new Error(`Request failed: ${response.status}`);
                return response.json();
            }),
            apiFetch(`${API_BASE_URL}/ships`).then((response) => {
                if (!response.ok) throw new Error(`Request failed: ${response.status}`);
                return response.json();
            }),
        ])
            .then(([empiresResult, starmapResult, shipsResult]) => {
                if (isCancelled) return;
                setEmpires(empiresResult);
                setShips(shipsResult);
                setSelectedShipName((currentName) =>
                    shipsResult.some((ship: Ship) => ship.model_name === currentName)
                        ? currentName
                        : shipsResult[0]?.model_name ?? null,
                );
                setStarmap(starmapResult);

                // Find the star that owns the first planet (if present)
                if (Array.isArray(empiresResult) && empiresResult.length > 0 && Array.isArray(empiresResult[0].planets) && empiresResult[0].planets.length > 0) {
                    const firstPlanetName = empiresResult[0].planets[0];
                    const foundStar = Array.isArray(starmapResult) ? (starmapResult as Star[]).find((s) => Array.isArray(s.planets) && s.planets.includes(firstPlanetName)) : undefined;
                    setSelectedStar((currentStar) => {
                        if (currentStar) return currentStar;
                        setSelectedStarShowsPlanets(true);
                        return foundStar ?? null;
                    });
                } else {
                    setSelectedStar((currentStar) => {
                        if (currentStar) return currentStar;
                        setSelectedStarShowsPlanets(false);
                        return null;
                    });
                }
            })
            .catch((error) => {
                console.error("Error fetching empires or starmap:", error);
            });

        return () => {
            isCancelled = true;
        };
    }, [gameStatus, refreshToken])

    useEffect(() => {
        if (gameStatus !== "active") return;
        let isCancelled = false;

        apiFetch(`${API_BASE_URL}/turn`)
            .then((response) => {
                if (!response.ok) throw new Error(`Request failed: ${response.status}`);
                return response.json();
            })
            .then((data) => {
                if (!isCancelled) {
                    setTurn(data.turn);
                }
            })
            .catch((error) => {
                console.error("Error fetching turn:", error);
            });

        return () => {
            isCancelled = true;
        };
    }, [gameStatus, refreshToken]);

    const createNewGame = async () => {
        if (gameStatus === "active" && !window.confirm("Start a new game? Your current game will be replaced.")) {
            return;
        }

        setIsCreatingGame(true);
        setGameError(null);
        try {
            const response = await apiFetch(`${API_BASE_URL}/games`, { method: "POST" });
            const responseText = await response.text();
            let result: { error?: string } = {};
            try {
                result = JSON.parse(responseText) as { error?: string };
            } catch {
                throw new Error(`Game service returned an unexpected response (${response.status})`);
            }
            if (!response.ok) {
                throw new Error(result.error ?? `Request failed: ${response.status}`);
            }
            clearGameState();
            setGameStatus("active");
            setRefreshToken((token) => token + 1);
        } catch (error) {
            console.error("Error creating a game:", error);
            setGameError(error instanceof Error ? error.message : "Unable to create a game");
        } finally {
            setIsCreatingGame(false);
        }
    };

    const deleteCurrentGame = async () => {
        if (!window.confirm("Delete your current game? This cannot be undone.")) {
            return;
        }

        setIsDeletingGame(true);
        setGameError(null);
        try {
            const response = await apiFetch(`${API_BASE_URL}/games/current`, { method: "DELETE" });
            const responseText = await response.text();
            let result: { error?: string } = {};
            try {
                result = JSON.parse(responseText) as { error?: string };
            } catch {
                throw new Error(`Game service returned an unexpected response (${response.status})`);
            }
            if (!response.ok) {
                throw new Error(result.error ?? `Request failed: ${response.status}`);
            }
            clearGameState();
            setGameStatus("not-created");
        } catch (error) {
            console.error("Error deleting the current game:", error);
            setGameError(error instanceof Error ? error.message : "Unable to delete the current game");
        } finally {
            setIsDeletingGame(false);
        }
    };

    const moveShip = async (ship: Ship, destination: string) => {
        const response = await apiFetch(`${API_BASE_URL}/ships/${encodeURIComponent(ship.model_name)}/move`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ destination }),
        });
        const responseText = await response.text();
        let result: { error?: string } = {};
        try {
            result = JSON.parse(responseText) as { error?: string };
        } catch {
            throw new Error(`Movement service returned an unexpected response (${response.status})`);
        }
        if (!response.ok) {
            throw new Error(result.error ?? `Request failed: ${response.status}`);
        }
        setRefreshToken((token) => token + 1);
    };

    const purchaseShip = async (model: ShipDesign, planet: string) => {
        const response = await apiFetch(`${API_BASE_URL}/empires/${encodeURIComponent(empires[0].name)}/ships`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ model_name: model.model_name, planet }),
        });
        const responseText = await response.text();
        let result: { error?: string } = {};
        try {
            result = JSON.parse(responseText) as { error?: string };
        } catch {
            throw new Error(`Shipyard returned an unexpected response (${response.status})`);
        }
        if (!response.ok) {
            throw new Error(result.error ?? `Request failed: ${response.status}`);
        }
        setRefreshToken((token) => token + 1);
    };

    const selectedShip = ships.find((ship) => ship.model_name === selectedShipName) ?? ships[0];

    if (gameStatus === "checking") {
        return <main className="home-screen"><p className="home-screen__status">Connecting to command...</p></main>;
    }

    if (gameStatus === "error") {
        return (
            <main className="home-screen">
                <section className="home-screen__panel">
                    <span className="home-screen__eyebrow">Command link unavailable</span>
                    <h1>Unable to reach the galaxy.</h1>
                    <p className="home-screen__error">{gameError}</p>
                    <button className="home-screen__button" type="button" onClick={() => setGameCheckToken((token) => token + 1)}>Retry connection</button>
                </section>
            </main>
        );
    }

    if (gameStatus === "not-created") {
        return (
            <main className="home-screen">
                <section className="home-screen__panel">
                    <span className="home-screen__eyebrow">King of the Galaxy · Command System</span>
                    <h1>Your galaxy<br />starts here.</h1>
                    <p>Chart an unclaimed frontier, build your empire, and shape the stars.</p>
                    {gameError && <p className="home-screen__error" role="alert">{gameError}</p>}
                    <button className="home-screen__button" type="button" disabled={isCreatingGame} onClick={() => void createNewGame()}>
                        {isCreatingGame ? "Generating your galaxy..." : "Create new game"}
                    </button>
                </section>
            </main>
        );
    }

    return (
        <>
            <nav className="game-actions" aria-label="Game actions">
                {gameError && <p className="game-actions__error" role="alert">{gameError}</p>}
                <button type="button" disabled={isCreatingGame || isDeletingGame} onClick={() => void createNewGame()}>
                    {isCreatingGame ? "Starting..." : "Start new game"}
                </button>
                <button className="game-actions__delete" type="button" disabled={isCreatingGame || isDeletingGame} onClick={() => void deleteCurrentGame()}>
                    {isDeletingGame ? "Deleting..." : "Delete game"}
                </button>
            </nav>
            <Starmap
                setSelectedStar={handleSelectedStar}
                empires={empires}
                ships={ships}
                selectedShipName={selectedShip?.model_name}
                onSelectShip={(ship) => setSelectedShipName(ship.model_name)}
                selectedStar={selectedStar}
                refreshToken={refreshToken}
                onMoveShip={moveShip}
            />
            {selectedStar && <StarView star={selectedStar} empires={empires} refreshToken={refreshToken} showPlanets={selectedStarShowsPlanets} />}
            {selectedShip && <ShipView ship={selectedShip} ships={ships} stars={starmap} onSelectShip={(ship) => setSelectedShipName(ship.model_name)} onMove={moveShip} />}
            {empires[0] && (
                <EmpireControls
                    empire={empires[0]}
                    refreshToken={refreshToken}
                    setRefreshToken={setRefreshToken}
                    turn={turn}
                    stars={starmap}
                    onPurchase={purchaseShip}
                />
            )}
        </>
    )
}

export default App