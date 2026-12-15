interface Window {
  mountCreator(top: HTMLElement, bottom: HTMLElement, options: {
    version: Promise<number>;
    key: string;
    rewardEnabled: boolean;
    atHome: () => boolean;
  }): () => void;
}
