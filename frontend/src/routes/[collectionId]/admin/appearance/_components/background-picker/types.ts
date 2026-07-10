export type ChampionOption = {
  id: number;
  name: string;
  alias: string;
  squareUrl: string;
};

export type SkinOption = {
  id: number;
  name: string;
  centeredSplashUrl: string | null;
  uncenteredSplashUrl: string | null;
  tileUrl: string | null;
  loadScreenUrl: string | null;
};
