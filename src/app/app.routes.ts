import { Routes } from '@angular/router';
import { ResponsiveShellComponent } from './shared/components/responsive-shell/responsive-shell.component';
import { CatalogComponent } from './pages/catalog/catalog.component';
import { HistoryComponent } from './pages/history/history.component';
import { RulesViewerComponent } from './pages/rules-viewer/rules-viewer.component';
import { NewMatchComponent } from './pages/new-match/new-match.component';
import { MatchLiveComponent } from './pages/match-live/match-live.component';
import { JoinRoomComponent } from './pages/remote-room/join-room.component';
import { HitsterRemotePlayerComponent } from './pages/remote-room/hitster-remote-player.component';
import { ImpostorRemotePlayerComponent } from './pages/remote-room/impostor-remote-player.component';
import { WavelengthRemotePlayerComponent } from './pages/remote-room/wavelength-remote-player.component';
import { FakeArtistRemotePlayerComponent } from './pages/remote-room/fake-artist-remote-player.component';
import { BigLieRemotePlayerComponent } from './pages/remote-room/big-lie-remote-player.component';
import { TwentyQuestionsRemotePlayerComponent } from './pages/remote-room/twenty-questions-remote-player.component';
import { StopRemotePlayerComponent } from './pages/remote-room/stop-remote-player.component';
import { QuickTriviaRemotePlayerComponent } from './pages/remote-room/quick-trivia-remote-player.component';
import { CodenamesRemotePlayerComponent } from './pages/remote-room/codenames-remote-player.component';
import { TabooRemotePlayerComponent } from './pages/remote-room/taboo-remote-player.component';
import { BrokenPhoneRemotePlayerComponent } from './pages/remote-room/broken-phone-remote-player.component';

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
    component: NewMatchComponent,
  },
  {
    path: 'match/live/:matchId',
    component: MatchLiveComponent,
  },
  {
    path: 'match/join',
    component: JoinRoomComponent,
  },
  {
    path: 'match/room/broken-phone/:roomId',
    component: BrokenPhoneRemotePlayerComponent,
  },
  {
    path: 'match/room/taboo/:roomId',
    component: TabooRemotePlayerComponent,
  },
  {
    path: 'match/room/codenames/:roomId',
    component: CodenamesRemotePlayerComponent,
  },
  {
    path: 'match/room/quick-trivia/:roomId',
    component: QuickTriviaRemotePlayerComponent,
  },
  {
    path: 'match/room/stop/:roomId',
    component: StopRemotePlayerComponent,
  },
  {
    path: 'match/room/twenty-questions/:roomId',
    component: TwentyQuestionsRemotePlayerComponent,
  },
  {
    path: 'match/room/big-lie/:roomId',
    component: BigLieRemotePlayerComponent,
  },
  {
    path: 'match/room/fake-artist/:roomId',
    component: FakeArtistRemotePlayerComponent,
  },
  {
    path: 'match/room/wavelength/:roomId',
    component: WavelengthRemotePlayerComponent,
  },
  {
    path: 'match/room/impostor/:roomId',
    component: ImpostorRemotePlayerComponent,
  },
  {
    path: 'match/room/:roomId',
    component: HitsterRemotePlayerComponent,
  },
  {
    path: '**',
    redirectTo: 'tabs/catalog',
  },
];
