# デスクトップの猫

ウィンドウの縁を歩いたり、WindowsのタスクバーやMacのDockでうたた寝したり。猫たちが交代で画面に遊びに来ます。nekomuのお部屋から、うちの猫を呼ぶこともできます。

<div class="downloads">
<div class="downloadItem" data-platform="windows">
<a class="download" href="nekomu.msix" download="nekomu.msix" aria-label="Windows x64 版をダウンロード（Intel / AMD）">Windows x64 <span>Intel / AMD</span></a>
<div class="release" aria-live="polite">Windows 10 / 11 (x64) · nekomu.msix</div>
</div>
<div class="downloadItem" data-platform="windows-arm64" hidden>
<a class="download" href="nekomu-arm64.msix" download="nekomu-arm64.msix" aria-label="Windows ARM64 版をダウンロード（Snapdragon など）">Windows ARM64 <span>Snapdragon など</span></a>
<div class="release" aria-live="polite">Windows 10 / 11 (ARM64) · nekomu-arm64.msix</div>
</div>
<div class="downloadItem" data-platform="macos">
<a class="download" href="nekomu.dmg" download="nekomu.dmg" aria-label="macOS 版をダウンロード（Apple Silicon）">macOS <span>Apple Silicon</span></a>
<div class="release" aria-live="polite">macOS 13以降 (Apple Silicon) · nekomu.dmg</div>
</div>
</div>

## インストール

### Windows

Windows 11、または Windows 10 バージョン 2004 以降で動きます。どちらの版か迷ったら、「設定」→「システム」→「バージョン情報」の「システムの種類」で、プロセッサが x64 か ARM かを確認してください。Windows 10 では、設定画面を開くのに Microsoft Edge WebView2 ランタイムの追加が必要なことがあります。

1. ダウンロードした `nekomu.msix`（x64）または `nekomu-arm64.msix`（ARM64）を開きます。
2. 発行元が「CLAIRCHANT LIMITED LIABILITY COMPANY」になっていることを確かめて、「インストール」を押します。
3. スタートメニューから「nekomu」を開くと、猫が現れます。

設定や終了などの操作は、画面右下の通知領域にある猫のアイコンから選びます。

### macOS

macOS 13以降（Apple Silicon）で動きます。

1. ダウンロードした `nekomu.dmg` を開きます。
2. `NekomuPerch.app` を「Applications」フォルダーへドラッグします。
3. アプリケーションから「nekomu」を開くと、猫が現れます。

設定や終了などの操作は、画面右上のメニューバーにある猫のアイコンから選びます。

## 猫と遊ぶ

猫の頭や胴を左クリックすると、ツンとつつけます。続けてつつくと、前足でお返しされるかもしれません。

そのままドラッグすると、首の後ろからふわっと持ち上がります。ウィンドウをよじ登っている猫や、置いてあるおもちゃもドラッグで別のウィンドウへ運べます。置きたいウィンドウの上端で離してみてください。下に足場がなければ、画面の下まで降ります。

画面に来る猫は、多いときで3匹。10分から1時間ほど過ごすと、画面の端から帰っていきます。ぬいぐるみやボールをくわえてくる猫もいます。ときには忘れて帰って、取りに戻ってくるかもしれません。近くのウィンドウで動きがあると、そちらを気にすることもあります。

## うちの猫を呼ぶ

はじめは、アプリに付いてくる猫や野良猫が現れます。nekomu.petで迎えた猫を呼ぶには、猫のアイコンのメニューで「nekomu.petに接続…」を選びます。ブラウザーが開くので、アプリと同じ6桁の数字が出ていることを確かめて、許可してください。

どの猫がいつ来るかは、猫しだいです。来ている間、お部屋では「お出かけ中」になります。お気に入りのぬいぐるみがある猫は、持ってくることもあります。猫が少ないおうちには、野良猫も遊びに来ます。

## 設定

Windowsでは通知領域、Macではメニューバーにある猫のアイコンから「設定…」を選びます。設定画面を開いている間は、猫が1匹その上にやってきます。

猫の大きさ（1/4〜4倍）や画面共有・録画に猫を映さない設定、猫たちが来る予定の確認、更新ができます。

パソコンにログインするたびに猫に会いたいときは、「一般」で「ログイン時に自動起動」をオンにしてください。初期設定はオフです。

## 更新と削除

Windows版、macOS版ともに、自動更新は初期設定でオンです。新しい版をダウンロードすると、猫がタスクバーやDockの裏などに隠れている間にアプリが再起動します。ほかのアプリが全画面表示中のときや、設定画面やメニューを開いている間は待ちます。

「設定…」→「バージョン情報」で自動更新をオフにできます。自分で更新するには「更新を確認」を押し、新しい版があれば「更新を適用」を押してください。

Macではアプリを「アプリケーション」フォルダーに入れてください。v0.3.0以前のMac版をお使いの場合は、最初の一度だけこのページから最新版をダウンロードし、アプリを終了して入れ替えてください。書き込み権限がない場合も手動で更新してください。Windowsの旧版で「設定…」がない場合は「バージョン情報と更新…」を開いてください。

削除は、Windowsでは「設定」→「アプリ」→「インストールされているアプリ」から、macOSでは「アプリケーション」フォルダーからゴミ箱へ移して行えます。nekomu.petに接続していたときは、先に設定画面の「うちの猫」で「接続を解除…」を押し、確認画面で「接続を解除」を選んでください。

## 情報の扱い

猫が近くの動きに反応できるように、アプリは猫の周りの画面を縮小して明るさの変化を調べます。Macでは画面収録を許可した場合だけ、この機能が働きます。アプリの「一般」で許可状態を確認し、「画面収録の許可を求める」または「画面収録の設定を開く」から設定できます。許可しなくても猫は遊びに来ます。画面の画像やウィンドウの位置はメモリ上でのみ処理し、保存も送信もしません。詳しくは[プライバシーポリシー](../privacy/)をご覧ください。
