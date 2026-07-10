<footer class="app-footer">
  <div class="app-footer__inner">
    <p class="app-footer__brand">&copy; 2026 PICKL.LOL</p>
    <p>
      PICKL.LOL is not endorsed by Riot Games and does not reflect the views or
      opinions of Riot Games or anyone officially involved in producing or
      managing League of Legends. League of Legends and Riot Games are
      trademarks or registered trademarks of Riot Games, Inc. League of Legends
      &copy; Riot Games, Inc.
    </p>
  </div>
</footer>

<style>
  .app-footer {
    border-top: 1px solid var(--border-default);
    background:
      linear-gradient(
        90deg,
        color-mix(in srgb, var(--surface-panel-muted) 58%, transparent),
        transparent
      ),
      var(--surface-shell);
  }

  .app-footer__inner {
    margin: 0 auto;
    display: grid;
    max-width: 1360px;
    gap: 0.45rem;
    padding: 1.1rem 1rem 1.25rem;
    color: var(--text-subtle);
    font-size: 0.72rem;
    line-height: 1.45;
  }

  .app-footer__brand {
    color: var(--text-muted);
    font-weight: 850;
    letter-spacing: 0;
  }

  @media (min-width: 768px) {
    .app-footer__inner {
      grid-template-columns: auto minmax(0, 1fr);
      align-items: start;
      gap: 1rem;
      padding-inline: 1.5rem;
    }
  }
</style>
