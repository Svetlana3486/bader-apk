package com.bader.challenges.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Cast
import androidx.compose.material.icons.rounded.Casino
import androidx.compose.material.icons.rounded.Games
import androidx.compose.material.icons.rounded.Group
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.bader.challenges.R
import com.bader.challenges.data.repository.AuthState
import com.bader.challenges.ui.components.BaderAmbientBackdrop
import com.bader.challenges.ui.components.ConnectionBanner
import com.bader.challenges.ui.components.GameStageOverlay
import com.bader.challenges.ui.components.ToasterOverlay
import com.bader.challenges.ui.screens.BroadcastScreen
import com.bader.challenges.ui.screens.HomeWheelScreen
import com.bader.challenges.ui.screens.LeaderboardMusicScreen
import com.bader.challenges.ui.screens.LiveScreen
import com.bader.challenges.ui.screens.LoginScreen
import com.bader.challenges.ui.screens.MiniGamesHubScreen
import com.bader.challenges.ui.screens.ParticipantsScreen
import com.bader.challenges.ui.screens.QuestionBankScreen
import com.bader.challenges.ui.screens.SettingsVipScreen
import com.bader.challenges.ui.theme.BaderColors
import com.bader.challenges.ui.theme.LalezarFont
import com.bader.challenges.ui.viewmodel.MainViewModel

private object Routes {
    const val HOME = "home"
    const val PLAYERS = "players"
    const val GAMES = "games"
    const val BROADCAST = "broadcast"
    const val SETTINGS = "settings"
    const val LIVE = "live"
    const val QUESTIONS = "questions"
    const val LEADERBOARD_MUSIC = "leaderboard_music"
}

private data class BottomTab(
    val route: String,
    val labelRes: Int,
    val icon: ImageVector
)

private val BOTTOM_TABS = listOf(
    BottomTab(Routes.HOME, R.string.nav_home, Icons.Rounded.Casino),
    BottomTab(Routes.PLAYERS, R.string.nav_players, Icons.Rounded.Group),
    BottomTab(Routes.GAMES, R.string.nav_games, Icons.Rounded.Games),
    BottomTab(Routes.BROADCAST, R.string.nav_broadcast, Icons.Rounded.Cast),
    BottomTab(Routes.SETTINGS, R.string.nav_settings, Icons.Rounded.Settings)
)

@Composable
fun BaderAppRoot(viewModel: MainViewModel) {
    val authState by viewModel.authState.collectAsState()
    val baseUrl by viewModel.baseUrl.collectAsState()
    val loginLoading by viewModel.loginLoading.collectAsState()
    val loginError by viewModel.loginError.collectAsState()
    val toasts by viewModel.toasts.collectAsState()
    val connectionStatus by viewModel.connectionStatus.collectAsState()
    val stage by viewModel.stage.collectAsState()
    val game by viewModel.game.collectAsState()
    val bank by viewModel.bank.collectAsState()
    val config by viewModel.config.collectAsState()

    Box(modifier = Modifier.fillMaxSize()) {
        when (authState) {
            AuthState.Checking -> {
                SplashCheckingScreen()
            }

            AuthState.Unauthenticated -> {
                LoginScreen(
                    initialBaseUrl = baseUrl,
                    loading = loginLoading,
                    errorMessage = loginError,
                    onClearError = { viewModel.clearLoginError() },
                    onLogin = { pass, url -> viewModel.login(pass, url) }
                )
            }

            AuthState.Authenticated -> {
                val navController = rememberNavController()
                val backStack by navController.currentBackStackEntryAsState()
                val currentRoute = backStack?.destination?.route ?: Routes.HOME
                val isBroadcast = currentRoute == Routes.BROADCAST

                Scaffold(
                    containerColor = BaderColors.Background,
                    contentWindowInsets = if (isBroadcast) WindowInsets(0, 0, 0, 0) else WindowInsets.safeDrawing,
                    bottomBar = {
                        if (!isBroadcast) {
                            NavigationBar(
                                containerColor = Color(0xFF0E0A04),
                                contentColor = BaderColors.LightGold,
                                tonalElevation = 0.dp
                            ) {
                                BOTTOM_TABS.forEach { tab ->
                                    val selected = currentRoute == tab.route
                                    NavigationBarItem(
                                        selected = selected,
                                        onClick = {
                                            navController.navigate(tab.route) {
                                                popUpTo(navController.graph.findStartDestination().id) {
                                                    saveState = true
                                                }
                                                launchSingleTop = true
                                                restoreState = true
                                            }
                                        },
                                        icon = {
                                            Icon(
                                                imageVector = tab.icon,
                                                contentDescription = stringResource(tab.labelRes)
                                            )
                                        },
                                        label = {
                                            Text(
                                                text = stringResource(tab.labelRes),
                                                fontSize = 11.sp,
                                                fontWeight = if (selected) FontWeight.Black else FontWeight.Medium,
                                                maxLines = 1
                                            )
                                        },
                                        colors = NavigationBarItemDefaults.colors(
                                            selectedIconColor = BaderColors.TextOnGold,
                                            selectedTextColor = BaderColors.LightGold,
                                            indicatorColor = BaderColors.PrimaryGold,
                                            unselectedIconColor = BaderColors.TextSecondary,
                                            unselectedTextColor = BaderColors.TextMuted
                                        )
                                    )
                                }
                            }
                        }
                    }
                ) { innerPadding ->
                    BaderAmbientBackdrop {
                        Column(
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(innerPadding)
                        ) {
                            ConnectionBanner(status = connectionStatus)

                            Box(modifier = Modifier.weight(1f)) {
                                NavHost(
                                    navController = navController,
                                    startDestination = Routes.HOME,
                                    modifier = Modifier.fillMaxSize()
                                ) {
                                    composable(Routes.HOME) {
                                        HomeWheelScreen(
                                            vm = viewModel,
                                            onOpenLive = { navController.navigate(Routes.LIVE) },
                                            onOpenQuestionBank = { navController.navigate(Routes.QUESTIONS) },
                                            onOpenLeaderboardMusic = { navController.navigate(Routes.LEADERBOARD_MUSIC) },
                                            onOpenBroadcast = { navController.navigate(Routes.BROADCAST) }
                                        )
                                    }
                                    composable(Routes.PLAYERS) {
                                        ParticipantsScreen(vm = viewModel)
                                    }
                                    composable(Routes.GAMES) {
                                        MiniGamesHubScreen(vm = viewModel)
                                    }
                                    composable(Routes.LIVE) {
                                        LiveScreen(vm = viewModel)
                                    }
                                    composable(Routes.QUESTIONS) {
                                        QuestionBankScreen(vm = viewModel)
                                    }
                                    composable(Routes.LEADERBOARD_MUSIC) {
                                        LeaderboardMusicScreen(vm = viewModel)
                                    }
                                    composable(Routes.SETTINGS) {
                                        SettingsVipScreen(vm = viewModel)
                                    }
                                    composable(Routes.BROADCAST) {
                                        BroadcastScreen(
                                            vm = viewModel,
                                            onExit = {
                                                val popped = navController.popBackStack()
                                                if (!popped) {
                                                    navController.navigate(Routes.HOME) {
                                                        popUpTo(navController.graph.findStartDestination().id) {
                                                            inclusive = false
                                                        }
                                                        launchSingleTop = true
                                                    }
                                                }
                                            }
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                // Interactive host GameStageOverlay across admin screens (Broadcast handles its own readOnly overlay)
                if (!isBroadcast && stage.phase != "idle" && stage.phase != "spinning") {
                    GameStageOverlay(
                        stage = stage,
                        game = game,
                        bank = bank,
                        vips = config.vips,
                        baseUrl = baseUrl,
                        readOnly = false,
                        onPickCategoryClick = { viewModel.setStagePhase("categories") },
                        onRespin = { viewModel.respinWheel() },
                        onSelectCategory = { cat -> viewModel.selectStageCategory(cat) },
                        onBackToWinner = { viewModel.setStagePhase("winner") },
                        onAnswered = { viewModel.sendStageResult("answered") },
                        onNewQuestion = { viewModel.newStageQuestion() },
                        onSkipped = { viewModel.sendStageResult("skipped") },
                        onBonusChallenge = { viewModel.bonusStageQuestion() },
                        onNewPenalty = { viewModel.newStagePenalty() },
                        onExcludeWinner = { viewModel.excludeStageWinner() },
                        onCloseToWheel = { viewModel.setStagePhase("idle") }
                    )
                }
            }
        }

        // Global Toast Overlay
        ToasterOverlay(
            toasts = toasts,
            onDismiss = { viewModel.dismissToast(it) },
            modifier = Modifier
                .align(Alignment.TopCenter)
                .windowInsetsPadding(WindowInsets.safeDrawing)
        )
    }
}

@Composable
private fun SplashCheckingScreen() {
    BaderAmbientBackdrop {
        Box(
            modifier = Modifier.fillMaxSize(),
            contentAlignment = Alignment.Center
        ) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                Image(
                    painter = painterResource(id = R.drawable.logo),
                    contentDescription = stringResource(R.string.app_name),
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .size(104.dp)
                        .clip(CircleShape)
                        .border(2.5.dp, BaderColors.PrimaryGold, CircleShape)
                )
                Text(
                    text = stringResource(R.string.app_name),
                    fontFamily = LalezarFont,
                    fontSize = 36.sp,
                    color = BaderColors.LightGold
                )
                Spacer(Modifier.height(4.dp))
                CircularProgressIndicator(
                    color = BaderColors.PrimaryGold,
                    strokeWidth = 3.dp,
                    modifier = Modifier.size(32.dp)
                )
                Text(
                    text = stringResource(R.string.login_checking),
                    style = MaterialTheme.typography.bodyLarge,
                    color = BaderColors.TextSecondary
                )
            }
        }
    }
}
