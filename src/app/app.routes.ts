import { Routes } from '@angular/router';
import { ResponsiveShellComponent } from './shared/components/responsive-shell/responsive-shell.component';
import { CatalogComponent } from './pages/catalog/catalog.component';
import { HistoryComponent } from './pages/history/history.component';
import { RulesViewerComponent } from './pages/rules-viewer/rules-viewer.component';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'tabs/catalog',
    pathMatch: 'full',
  },
  {
    path: 'tabs',
    component: ResponsiveShellComponent,
    children: [
      {
        path: '',
        redirectTo: 'catalog',
        pathMatch: 'full',
      },
      {
        path: 'catalog',
        component: CatalogComponent,
      },
      {
        path: 'history',
        component: HistoryComponent,
      },
      {
        path: 'rules',
        component: RulesViewerComponent,
      },
    ],
  },
  {
    path: 'match/new/:gameId',
    loadComponent: () =>
      import('./pages/new-match/new-match.component').then((m) => m.NewMatchComponent),
  },
  {
    path: 'match/live/:matchId',
    loadComponent: () =>
      import('./pages/match-live/match-live.component').then((m) => m.MatchLiveComponent),
  },
  {
    path: 'match/join',
    loadComponent: () =>
      import('./pages/remote-room/join-room.component').then((m) => m.JoinRoomComponent),
  },
  {
    path: 'match/room/guess-who/:roomId',
    loadComponent: () =>
      import('./pages/remote-room/guess-who-remote-player.component').then(
        (m) => m.GuessWhoRemotePlayerComponent
      ),
  },
  {
    path: 'match/room/broken-phone/:roomId',
    loadComponent: () =>
      import('./pages/remote-room/broken-phone-remote-player.component').then(
        (m) => m.BrokenPhoneRemotePlayerComponent
      ),
  },
  {
    path: 'match/room/taboo/:roomId',
    loadComponent: () =>
      import('./pages/remote-room/taboo-remote-player.component').then(
        (m) => m.TabooRemotePlayerComponent
      ),
  },
  {
    path: 'match/room/codenames/:roomId',
    loadComponent: () =>
      import('./pages/remote-room/codenames-remote-player.component').then(
        (m) => m.CodenamesRemotePlayerComponent
      ),
  },
  {
    path: 'match/room/quick-trivia/:roomId',
    loadComponent: () =>
      import('./pages/remote-room/quick-trivia-remote-player.component').then(
        (m) => m.QuickTriviaRemotePlayerComponent
      ),
  },
  {
    path: 'match/room/stop/:roomId',
    loadComponent: () =>
      import('./pages/remote-room/stop-remote-player.component').then(
        (m) => m.StopRemotePlayerComponent
      ),
  },
  {
    path: 'match/room/twenty-questions/:roomId',
    loadComponent: () =>
      import('./pages/remote-room/twenty-questions-remote-player.component').then(
        (m) => m.TwentyQuestionsRemotePlayerComponent
      ),
  },
  {
    path: 'match/room/big-lie/:roomId',
    loadComponent: () =>
      import('./pages/remote-room/big-lie-remote-player.component').then(
        (m) => m.BigLieRemotePlayerComponent
      ),
  },
  {
    path: 'match/room/fake-artist/:roomId',
    loadComponent: () =>
      import('./pages/remote-room/fake-artist-remote-player.component').then(
        (m) => m.FakeArtistRemotePlayerComponent
      ),
  },
  {
    path: 'match/room/wavelength/:roomId',
    loadComponent: () =>
      import('./pages/remote-room/wavelength-remote-player.component').then(
        (m) => m.WavelengthRemotePlayerComponent
      ),
  },
  {
    path: 'match/room/impostor/:roomId',
    loadComponent: () =>
      import('./pages/remote-room/impostor-remote-player.component').then(
        (m) => m.ImpostorRemotePlayerComponent
      ),
  },
  {
    path: 'match/room/:roomId',
    loadComponent: () =>
      import('./pages/remote-room/hitster-remote-player.component').then(
        (m) => m.HitsterRemotePlayerComponent
      ),
  },
  {
    path: '**',
    redirectTo: 'tabs/catalog',
  },
];
