<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { DropdownMenu } from 'bits-ui';
	import {
		LayoutDashboard,
		Wallet,
		ReceiptText,
		Utensils,
		Users,
		Plus,
		RefreshCw,
		Sun,
		Moon,
		SunMoon,
		ChevronDown,
		LoaderCircle,
		Menu,
		X,
		Check,
		CircleAlert,
		Camera,
		Crown,
		Pencil,
		LogOut,
		PawPrint,
		IdCard
	} from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import Avatar from '$lib/components/Avatar.svelte';
	import ExciterLoader from '$lib/components/ExciterLoader.svelte';
	import FarmGate from '$lib/components/FarmGate.svelte';
	import LoadingSkeleton from '$lib/components/LoadingSkeleton.svelte';
	import { sidebarSwipe } from '$lib/client/sidebar-swipe';
	import BillDetail from '$lib/components/BillDetail.svelte';
	import MemberProfileDialog from '$lib/components/MemberProfileDialog.svelte';
	import DatabaseReset from '$lib/components/DatabaseReset.svelte';
	import NotificationsMenu from '$lib/components/NotificationsMenu.svelte';
	import Overview from '$lib/components/views/Overview.svelte';
	import Recap2026Launcher from '$lib/recap-2026/Recap2026Launcher.svelte';
	import Balances from '$lib/components/views/Balances.svelte';
	import { Switch } from '$lib/components/ui/switch';
	import {
		apiBase,
		fetchState,
		initializeAuth,
		beginDiscordLogin,
		logout,
		getSession,
		selectGroup,
		saveDiscordNotificationPreference,
		saveNotificationCursor,
		saveSettlementFlowPreference,
		sendCommand
	} from '$lib/client/api';
	import { createActiveGroupSession, GroupSessionChanged } from '$lib/client/active-group-session';
	import { createIndexedDbGroupCache } from '$lib/client/group-cache';
	import { createGachaStore } from '$lib/client/gacha-store.svelte';
	import {
		initPreferences,
		isTestEnv,
		preferences,
		setTestView,
		setTheme
	} from '$lib/client/preferences.svelte';
	import type { SettlementFlowUpdate } from '$lib/domain/types';
	const themeOptions = [
		{ value: 'light', label: 'Sáng', icon: Sun },
		{ value: 'dark', label: 'Tối', icon: Moon },
		{ value: 'system', label: 'Hệ thống', icon: SunMoon }
	] as const;
	const loadBalancesDebug = isTestEnv ? () => import('$lib/components/views/BalancesDebug.svelte') : null;
	// Lazy-load secondary views (especially Leaderboard/three and BillComposer/mathjs) out of the initial chunk.
	const viewLoaders: Record<string, () => Promise<{ default: any }>> = {
		'/new-bill': () => import('$lib/components/views/BillComposer.svelte'),
		'/activity': () => import('$lib/components/views/Activity.svelte'),
		'/members': () => import('$lib/components/views/Management.svelte'),
		'/matrix': () => import('$lib/components/views/DebtMatrix.svelte'),
		'/leaderboard': () => import('$lib/components/views/Leaderboard.svelte'),
		'/groups': () => import('$lib/components/views/Groups.svelte'),
		'/gacha': () => import('$lib/components/views/Gacha.svelte'),
		'/profile': () => import('$lib/components/views/Profile.svelte')
	};
	let loadedViews = $state<Record<string, any>>({});
	function ensureView(path: string) {
		if (loadedViews[path]) return Promise.resolve(loadedViews[path]);
		const loader = viewLoaders[path];
		if (!loader) return Promise.resolve(null);
		return loader().then((module) => {
			loadedViews = { ...loadedViews, [path]: module.default };
			return module.default;
		});
	}
	const groupSession = createActiveGroupSession(
		{
			initializeAuth,
			logout,
			getSession,
			selectGroup,
			fetchState,
			sendCommand,
			saveDiscordNotificationPreference,
			saveSettlementFlowPreference,
			saveNotificationCursor
		},
		() => page.url.searchParams.get('group'),
		createIndexedDbGroupCache(apiBase())
	);
	const sessionData = $derived($groupSession.session);
	const appState = $derived($groupSession.active?.state ?? null);
	const group = $derived($groupSession.active?.group ?? null);
	const selectedGroupId = $derived(group?.id ?? '');
	const actor = $derived(sessionData?.user.id ?? '');
	const gacha = $derived(selectedGroupId && actor ? createGachaStore(selectedGroupId) : null);
	const notificationCursor = $derived(
		selectedGroupId ? (sessionData?.user.preferences?.notifications?.[selectedGroupId]?.cursor ?? null) : null
	);
	const { loading, error, busy } = $derived($groupSession);
	let toast = $state('');
	let toastIsError = $state(false);
	let mobileMenu = $state(false);
	let accountOpen = $state(false);
	let profileOpen = $state(false);
	let focusMissingBank = $state(false);
	let notificationBillOpen = $state(false);
	let notificationBillId = $state('');
	let resetOpen = $state(false);
	const notificationBill = $derived(appState?.bills.find((bill) => bill.id === notificationBillId));
	let mainContent = $state<HTMLElement>();
	let mobilePageAnimation: Animation | undefined;
	let cameraInput = $state<HTMLInputElement>();
	let cameraContext: { groupId: string; actor: string } | null = null;
	let cameraBusy = $state(false);
	let billComposer = $state<{
		attachCapturedPhoto: (file: File) => Promise<void>;
		isProcessingImage: () => boolean;
	}>();
	const navigationSections = [
		{
			label: 'Chức năng chính',
			items: [
				{ path: '/new-bill', label: 'Tạo hoá đơn', icon: Plus },
				{ path: '/balances', label: 'Tài khoản của bạn', icon: Wallet }
			]
		},
		{
			label: 'Thống kê nhóm',
			items: [
				{ path: '/overview', label: 'Tổng quan', icon: LayoutDashboard },
				{ path: '/matrix', label: 'Ma trận nợ nần', icon: Users }
			]
		},
		{
			label: 'Giải trí',
			items: [
				{ path: '/profile', label: 'Trang cá nhân', icon: IdCard },
				{ path: '/gacha', label: 'Trại chó', icon: PawPrint },
				{ path: '/leaderboard', label: 'Bảng xếp hạng', icon: Crown }
			]
		},
		{
			label: 'Quản lý',
			items: [
				{ path: '/activity', label: 'Ledger', icon: ReceiptText },
				{ path: '/members', label: 'Thành viên & quản lý', icon: Users },
				{ path: '/groups', label: 'Nhóm', icon: Users }
			]
		}
	];
	const navigation = navigationSections.flatMap(({ items }) => items);
	const bottomNavigation = [
		{ path: '/balances', lines: ['Tài khoản', 'của bạn'] },
		{ path: '/new-bill', lines: ['Tạo', 'hoá đơn'] },
		{ path: '/overview', lines: ['Tổng', 'quan'] },
		{ path: '/matrix', lines: ['Ma trận', 'nợ nần'] }
	].map(({ path, lines }) => ({ ...navigation.find((item) => item.path === path)!, lines }));
	const section = $derived(page.url.pathname === '/' ? '/balances' : page.url.pathname);
	const currentMember = $derived(appState?.members.find((member) => member.id === actor));
	const canCaptureBill = $derived(
		!!sessionData && !!appState && !!currentMember?.active && !loading && !error
	);
	const accountMember = $derived(sessionData?.user ?? currentMember);
	/** First letters of up to two words, e.g. "Hội ăn trưa" → "HĂ". */
	const groupInitials = $derived(
		(group?.name ?? '')
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((word) => Array.from(word)[0])
			.join('')
			.toLocaleUpperCase('vi') || '?'
	);
	let toastTimer: ReturnType<typeof setTimeout>;
	async function navigateFromBottomBar(event: MouseEvent, path: string) {
		mobileMenu = false;
		if (
			event.button !== 0 ||
			event.metaKey ||
			event.ctrlKey ||
			event.shiftKey ||
			event.altKey ||
			section === path
		)
			return;
		event.preventDefault();
		mobilePageAnimation?.cancel();
		await goto(path, { replace: true });
		if (section !== path || !mainContent || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		mobilePageAnimation = mainContent.animate(
			[
				{ opacity: 0, transform: 'translateY(10px)' },
				{ opacity: 1, transform: 'translateY(0)' }
			],
			{ duration: 200, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
		);
	}
	function notify(message: string, isError = false) {
		clearTimeout(toastTimer);
		toast = message;
		toastIsError = isError;
		toastTimer = setTimeout(() => (toast = ''), 5500);
	}
	function changeSettlementFlowPreference(groupId: string, change: SettlementFlowUpdate) {
		void groupSession.changeSettlementFlowPreference(groupId, change).catch(() => {
			notify('Chưa lưu được tùy chọn dòng tiền.', true);
		});
	}
	function openBillCamera() {
		cameraContext = { groupId: selectedGroupId, actor };
		cameraInput?.click();
	}
	async function capturedBillPhoto(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		const context = cameraContext;
		cameraContext = null;
		if (
			!file ||
			!context ||
			!canCaptureBill ||
			context.groupId !== selectedGroupId ||
			context.actor !== actor
		)
			return;
		cameraBusy = true;
		mobileMenu = false;
		try {
			await ensureView('/new-bill');
			await goto('/new-bill', { replace: true });
			await tick();
			if (context.groupId !== selectedGroupId || context.actor !== actor || !currentMember?.active) return;
			if (!billComposer) throw new Error('Không mở được hóa đơn. Vui lòng thử lại.');
			await billComposer.attachCapturedPhoto(file);
		} catch (cause) {
			notify((cause as Error).message || 'Không mở được hóa đơn. Vui lòng thử lại.', true);
		} finally {
			cameraBusy = false;
		}
	}
	function changeGroup(id: string) {
		profileOpen = false;
		accountOpen = false;
		notificationBillOpen = false;
		notificationBillId = '';
		return groupSession.select(id);
	}
	function signOutUser() {
		accountOpen = false;
		profileOpen = false;
		notificationBillOpen = false;
		notificationBillId = '';
		return groupSession.signOut();
	}
	function markNotificationsSeen() {
		if (!selectedGroupId) return;
		void groupSession.changeNotificationCursor(selectedGroupId, new Date().toISOString()).catch(() => {});
	}
	function openNotificationBill(billId: string) {
		notificationBillId = billId;
		notificationBillOpen = true;
	}
	$effect(() => {
		if (!selectedGroupId) {
			accountOpen = false;
			profileOpen = false;
		}
	});
	$effect(() => {
		if (!appState || !selectedGroupId || notificationCursor !== null) return;
		void groupSession.changeNotificationCursor(selectedGroupId, new Date().toISOString()).catch(() => {});
	});
	$effect(() => {
		const target = !appState && sessionData ? '/groups' : section;
		if (!loadedViews[target] && viewLoaders[target]) void ensureView(target);
	});
	/** Fetched once the page has settled, so announcing badges never delays the first paint. */
	let BadgeNews = $state.raw<typeof import('$lib/components/BadgeNews.svelte').default | null>(null);
	$effect(() => {
		if (BadgeNews || !appState || !gacha?.ready) return;
		const timer = setTimeout(async () => {
			BadgeNews = (await import('$lib/components/BadgeNews.svelte').catch(() => null))?.default ?? null;
		}, 1500);
		return () => clearTimeout(timer);
	});
	const activeCommand = $derived($groupSession.active?.command);
	const run = $derived.by(() => {
		const send = activeCommand;
		return async (command: string, input: unknown, message = 'Đã lưu thay đổi.') => {
			if (!send) throw new GroupSessionChanged();
			try {
				const reference = await send(command, input);
				if (message) notify(message);
				return reference;
			} catch (cause) {
				if (!(cause instanceof GroupSessionChanged)) notify((cause as Error).message, true);
				throw cause;
			}
		};
	});
	onMount(() => {
		initPreferences();
		void groupSession.initialize();
		const poll = () => {
			gacha?.refresh();
			if (!busy && document.visibilityState === 'visible') void groupSession.refresh().catch(() => {});
		};
		const interval = setInterval(poll, 15000);
		document.addEventListener('visibilitychange', poll);
		return () => {
			mobilePageAnimation?.cancel();
			clearInterval(interval);
			document.removeEventListener('visibilitychange', poll);
			clearTimeout(toastTimer);
		};
	});
</script>

<svelte:head
	><title>Chia tiền ăn</title><meta
		name="description"
		content="Quản lý hóa đơn, thanh toán và nợ nội bộ."
	/></svelte:head
>
<svelte:window
	onkeydown={(event) => {
		if (event.key === 'Escape') mobileMenu = false;
	}}
/>
{#if !loading && !sessionData}
	<div class="auth-page">
		<span class="brand-mark"><Utensils size={28} /></span>
		<h1>Chia tiền ăn</h1>
		<Button onclick={beginDiscordLogin}>Đăng nhập bằng Discord</Button>{#if error}<p
				class="validation-error"
				role="alert"
			>
				{error}
			</p>
			<Button variant="outline" onclick={groupSession.initialize}>Kết nối lại</Button>{/if}
	</div>
{:else}<a class="skip-link" href="#main-content">Đến nội dung chính</a>
	<div class="app-shell" class:has-mobile-camera={canCaptureBill}>
		{#if mobileMenu}<button
				class="mobile-backdrop"
				aria-label="Đóng trình đơn bên"
				onclick={() => (mobileMenu = false)}
			></button>{/if}
		<aside id="main-sidebar" class:mobile-open={mobileMenu}>
			<a class="brand" href="/overview" onclick={() => (mobileMenu = false)}
				><span class="brand-mark"><Utensils size={23} /></span><span>Chia tiền ăn</span></a
			>
			<div class="workspace group-selector">
				<span class="workspace-symbol" aria-hidden="true">{groupInitials}</span>
				<strong class="workspace-label" aria-hidden="true">{group?.name || 'Chọn nhóm'}</strong>
				<ChevronDown size={17} aria-hidden="true" />
				<select
					id="current-group"
					name="current-group"
					aria-label="Nhóm hiện tại"
					value={selectedGroupId}
					disabled={busy || !sessionData?.groups.length}
					onchange={async (event) => {
						if (event.currentTarget.value) await changeGroup(event.currentTarget.value);
					}}
				>
					{#each sessionData?.groups ?? [] as item}<option value={item.id}>{item.name}</option>{/each}
				</select>
			</div>
			<nav aria-label="Điều hướng chính">
				{#each navigationSections as group}
					<div class="nav-group">
						<span class="nav-group-label">{group.label}</span>
						{#each group.items as item}
							<a
								href={item.path}
								class:active={section === item.path}
								aria-current={section === item.path ? 'page' : undefined}
								onclick={() => (mobileMenu = false)}
								><item.icon size={19} /><span>{item.label}</span
								>{#if item.path === '/activity' && appState}<span class="nav-count"
										>{appState.ledger.length}</span
									>{:else if item.path === '/gacha' && appState && gacha?.due}<span class="nav-count nav-due"
										>Điểm danh</span
									>{/if}</a
							>
						{/each}
					</div>
				{/each}
			</nav>
			<div class="sidebar-bottom">
				<div class="theme-picker" role="group" aria-label="Giao diện">
					{#each themeOptions as option}
						<button
							type="button"
							class:active={preferences.theme === option.value}
							aria-pressed={preferences.theme === option.value}
							title={option.label}
							onclick={() => setTheme(option.value)}
						>
							<option.icon size={16} aria-hidden="true" /><span>{option.label}</span>
						</button>
					{/each}
				</div>
				{#if isTestEnv}<div class="env-toggle">
						<button type="button" tabindex="-1" onclick={() => setTestView(!preferences.testView)}
							><strong>Giao diện QA</strong><small
								>{preferences.testView ? 'Đang xem bản thử nghiệm' : 'Đang xem như bản chính thức'}</small
							></button
						><Switch aria-label="Giao diện QA" checked={preferences.testView} onCheckedChange={setTestView} />
					</div>{/if}
				{#if preferences.testView}<div class="local-status">
						<span></span> Môi trường thử nghiệm cục bộ
					</div>{/if}
			</div>
		</aside>
		<div class="main-shell">
			<header class="topbar">
				<div class="breadcrumb">
					<button
						class="icon-button mobile-toggle"
						aria-label="Mở trình đơn"
						aria-expanded={mobileMenu}
						aria-controls="main-sidebar"
						onclick={() => (mobileMenu = true)}><Menu size={21} /></button
					><span>{group?.name || 'Chọn nhóm'}</span><span class="slash">/</span><strong
						>{section === '/new-bill'
							? 'Tạo hoá đơn'
							: navigation.find((n) => n.path === section)?.label || 'Không tìm thấy'}</strong
					>
				</div>
				<div class="topbar-actions">
					{#if preferences.testView}<span class="demo-badge"><span></span> Dữ liệu mẫu</span
						>{/if}{#if appState && actor && selectedGroupId}{#key selectedGroupId + actor}<NotificationsMenu
								{appState}
								{actor}
								cursor={notificationCursor}
								onSeen={markNotificationsSeen}
								onBillClick={openNotificationBill}
							/>{/key}{/if}
					<div class="topbar-divider"></div>
					<DropdownMenu.Root bind:open={accountOpen}>
						<DropdownMenu.Trigger class="account-button" aria-label="Tài khoản">
							<Avatar member={accountMember} size="small" /><span
								>{accountMember?.name || 'Đang kết nối'}</span
							><ChevronDown size={14} />
						</DropdownMenu.Trigger>
						<DropdownMenu.Portal>
							<DropdownMenu.Content
								class="account-menu"
								sideOffset={8}
								align="end"
								collisionPadding={12}
								strategy="fixed"
								onCloseAutoFocus={(event) => {
									if (profileOpen) event.preventDefault();
								}}
							>
								<DropdownMenu.Item
									class="account-menu-item"
									disabled={!currentMember?.active}
									onSelect={() => {
										focusMissingBank = false;
										profileOpen = true;
									}}><Pencil size={16} aria-hidden="true" />Thông tin tài khoản</DropdownMenu.Item
								>
								<DropdownMenu.Item
									class="account-menu-item"
									onSelect={() => {
										void signOutUser();
									}}><LogOut size={16} aria-hidden="true" />Đăng xuất</DropdownMenu.Item
								>
							</DropdownMenu.Content>
						</DropdownMenu.Portal>
					</DropdownMenu.Root>
				</div>
			</header>
			<main id="main-content" bind:this={mainContent} use:sidebarSwipe={() => (mobileMenu = true)}>
				{#if loading}
					<ExciterLoader />
				{:else if error}
					<div class="loading-panel">
						<CircleAlert size={35} />
						<h1>Chưa kết nối được dữ liệu</h1>
						<p>{error}</p>
						<Button onclick={groupSession.initialize}><RefreshCw size={16} /> Kết nối lại</Button>
					</div>
				{:else if sessionData && (section === '/groups' || !appState)}
					{@const GroupsView = loadedViews['/groups']}
					{#if GroupsView}
						<GroupsView
							session={sessionData}
							onReset={() => (resetOpen = true)}
							onConfigure={groupSession.configure}
							onSelect={async (id: string) => {
								if (await changeGroup(id)) await goto('/', { replace: true });
							}}
						/>
					{:else}
						<LoadingSkeleton />
					{/if}
				{:else if appState && currentMember}
					{#key selectedGroupId + actor}
						{#if section === '/overview'}<Overview
								{appState}
								{actor}
								{run}
								{busy}
								groupId={selectedGroupId}
							/>
						{:else if section === '/new-bill'}
							{@const BillComposerView = loadedViews['/new-bill']}
							{#if BillComposerView}{#key actor}<BillComposerView
										bind:this={billComposer}
										{appState}
										{actor}
										{run}
										{busy}
										groupId={selectedGroupId}
										aiEnabled={!!group?.aiEnabled}
										groupName={group?.name ?? ''}
										discordNotificationPreference={sessionData?.user.preferences?.discordBillNotifications ??
											true}
										onDiscordNotificationPreferenceChange={groupSession.changeDiscordNotificationPreference}
									/>{/key}
							{:else}
								<LoadingSkeleton />
							{/if}
						{:else if section === '/balances'}
							{@const balanceProps = {
								appState,
								actor,
								run,
								busy,
								groupId: selectedGroupId,
								flowPreference: sessionData?.user.preferences?.settlementFlow?.[selectedGroupId],
								onFlowPreferenceChange: (change: SettlementFlowUpdate) =>
									changeSettlementFlowPreference(selectedGroupId, change),
								onEditAccount: () => {
									focusMissingBank = true;
									profileOpen = true;
								}
							}}
							{#if loadBalancesDebug && preferences.testView}
								{#await loadBalancesDebug() then { default: BalancesDebug }}
									<BalancesDebug {...balanceProps} />
								{/await}
							{:else}
								<Balances {...balanceProps} />
							{/if}
						{:else if section === '/activity'}
							{@const ActivityView = loadedViews['/activity']}
							{#if ActivityView}
								<ActivityView {appState} {actor} {run} {busy} groupId={selectedGroupId} />
							{:else}
								<LoadingSkeleton />
							{/if}
						{:else if section === '/members'}
							{@const ManagementView = loadedViews['/members']}
							{#if ManagementView}
								<ManagementView {appState} {actor} {run} {busy} groupId={selectedGroupId} />
							{:else}
								<LoadingSkeleton />
							{/if}
						{:else if section === '/matrix'}
							{@const DebtMatrixView = loadedViews['/matrix']}
							{#if DebtMatrixView}
								<DebtMatrixView {appState} {actor} {run} {busy} />
							{:else}
								<LoadingSkeleton />
							{/if}
						{:else if section === '/leaderboard'}
							{@const LeaderboardView = loadedViews['/leaderboard']}
							{#if LeaderboardView}
								<LeaderboardView {appState} {actor} groupName={group?.name ?? ''} />
							{:else}
								<LoadingSkeleton />
							{/if}
						{:else if section === '/gacha' && gacha}
							{@const GachaView = loadedViews['/gacha']}
							{#if GachaView}
								<GachaView store={gacha} groupId={selectedGroupId} members={appState.members} history={appState} {actor} />
							{:else}
								<FarmGate progress={0.1} />
							{/if}
						{:else if section === '/profile' && gacha}
							{@const ProfileView = loadedViews['/profile']}
							{#if ProfileView}
								<ProfileView
									{appState}
									{actor}
									{run}
									{busy}
									groupId={selectedGroupId}
									memberId={page.url.searchParams.get('member') ?? actor}
									store={gacha}
								/>
							{:else}
								<LoadingSkeleton />
							{/if}
						{:else}<div class="empty-state">
								<h1>Không tìm thấy trang</h1>
								<Button href="/overview">Về tổng quan</Button>
							</div>{/if}
					{/key}
					<Recap2026Launcher {appState} {actor} groupName={group?.name ?? ''} floating />
				{/if}
			</main>
			<footer>
				<span>100% prompt bởi Yoasobi Fangei Club</span>
			</footer>
		</div>
	</div>
	{#if canCaptureBill}
		<input
			bind:this={cameraInput}
			type="file"
			accept="image/*"
			capture="environment"
			hidden
			aria-label="Chụp ảnh hóa đơn bằng camera"
			onchange={capturedBillPhoto}
			oncancel={() => (cameraContext = null)}
		/>
		<div class="mobile-camera-bar">
			<nav class="mobile-bottom-navigation" aria-label="Điều hướng nhanh">
				{#each bottomNavigation as item, index}
					{#if index === 2}<span aria-hidden="true"></span>{/if}
					<a
						class="mobile-bottom-link"
						class:active={section === item.path}
						href={item.path}
						aria-label={item.label}
						aria-current={section === item.path ? 'page' : undefined}
						onclick={(event) => void navigateFromBottomBar(event, item.path)}
						><item.icon size={20} aria-hidden="true" /><span class="mobile-bottom-label"
							>{#each item.lines as line}<span>{line}</span>{/each}</span
						></a
					>
				{/each}
			</nav>
			<button
				type="button"
				class="mobile-bill-camera"
				aria-label="Chụp ảnh hóa đơn"
				title="Chụp ảnh hóa đơn"
				aria-busy={cameraBusy}
				disabled={busy || cameraBusy || (section === '/new-bill' && !!billComposer?.isProcessingImage())}
				onclick={openBillCamera}
			>
				{#if cameraBusy}<LoaderCircle class="spin" size={26} />{:else}<Camera size={26} />{/if}
			</button>
		</div>
	{/if}
	{#if toast}<div
			class:error-toast={toastIsError}
			class:camera-toast-offset={canCaptureBill}
			class="toast"
			role="status"
		>
			{#if toastIsError}<CircleAlert size={19} />{:else}<Check size={19} />{/if}<span>{toast}</span><button
				aria-label="Đóng thông báo"
				onclick={() => (toast = '')}><X size={15} /></button
			>
		</div>{/if}
	{#if BadgeNews && appState && gacha}{#key gacha}
			<BadgeNews {appState} {actor} store={gacha} />
		{/key}{/if}
	{#if appState}<BillDetail
			bind:open={notificationBillOpen}
			bill={notificationBill}
			{appState}
			{actor}
			{run}
			{busy}
			groupId={selectedGroupId}
		/>{/if}
	<MemberProfileDialog
		bind:open={profileOpen}
		{focusMissingBank}
		member={currentMember}
		{actor}
		canManageRoles={currentMember?.role === 'admin'}
		{run}
		{busy}
		title="Thông tin tài khoản"
		description={`Nhóm: ${group?.name ?? ''}. Thông tin ngân hàng dùng để tạo QR.`}
	/>
{/if}
<DatabaseReset bind:open={resetOpen} {actor} onComplete={signOutUser} />
