# Microsoft Store提出用の下書き

[デスクトップアプリの技術資料](../desktop.md) · [プライバシーポリシー](../../online/privacy.md)

## 会社とアプリ

| 項目 | 内容 |
| --- | --- |
| アカウント | Company |
| 会社名 | clairchant合同会社（英語表記: clairchant LLC）。登記またはD-U-N-Sの表記にそろえる |
| アプリ名の候補 | 1. nekomu 2. nekomu desktop |
| 価格 | 無料 |
| 公開範囲 | 最初はPrivate audience。一般公開にすると戻せない |
| 言語 | 日本語（アプリの画面が日本語のみのため） |
| プライバシーポリシー | https://nekomu.pet/privacy/ |
| サポート連絡先 | 〒150-0043 東京都渋谷区道玄坂1-12-1 渋谷マークシティW 22階、support@clairchant.jp、【電話番号】 |

## 短い説明

ウィンドウやタスクバーの上で、猫が暮らします。nekomu.petで迎えた、うちの猫も連れてこられます。

## 説明

パソコンの画面に、猫たちが交代で遊びに来ます。多いときは3匹。ぬいぐるみやボールをくわえてくる猫もいます。

開いているウィンドウの縁やタスクバーが、猫の足場です。飛び移ったり、座ってくつろいだり、裏に隠れて顔を出したり。高いところへはよじ登り、届かなければ梯子を使います。乗っているウィンドウを動かすと、驚いて跳ねたり、縁にぶら下がったりします。

■ お仕事の邪魔をしません
猫をクリックしてつついたり、ドラッグで別のウィンドウに移したりできます。猫以外の部分はそのまま下のウィンドウを操作できます。猫がウィンドウを動かしたり閉じたりすることはありません。全画面表示の間は隠れます。猫の大きさの変更や、画面共有・録画に映さない設定もあります。

■ うちの猫も遊びに来る
nekomu.petで迎えた猫がいれば、ブラウザーで許可するだけでデスクトップにも来るようになります。いつ来るかは猫しだい。10分から1時間ほど遊んだら、おうちへ帰ります。つながなくても、アプリの猫や野良猫と遊べます。

■ 画面の内容は保存・送信しません
読み取るのは、ウィンドウの位置や種類、マウスの動き、そして猫が動くものを気にするための粗い画面変化（256×256程度のタイル単位の差分）だけです。ウィンドウのタイトルや文字は読み取らず、画面の情報を保存したり外へ送ったりすることもありません。

■ ご利用の前に
・猫が歩くのはメインの画面だけです。タスクバーは画面の下に置いてください。
・3Dで描くため、メモリを100MBほど使います。
・設定画面にはMicrosoft Edge WebView2ランタイムが必要です。Windows 11には標準で入っています。
・終わるときは、通知領域の猫のアイコンから「終了」を選んでください。

## スクリーンショット（4枚以上）

個人の情報やほかの製品の画面が写らないよう、無地の壁紙と中身のないウィンドウで撮る。

1. ウィンドウの上でくつろぐ猫
2. ウィンドウからウィンドウへ飛び移るところ
3. タスクバーの裏から顔を出すところ
4. 梯子を登るところ
5. 設定画面と、その上に座る猫

## runFullTrustが必要な理由

> nekomu is a classic Win32 (C++) desktop app packaged as MSIX. It shows an animated cat in a transparent, always-on-top window. The cat walks along the edges of the user's open windows and the taskbar. Only the cat's head and body accept clicks and drags; all other areas pass clicks through to underlying windows.
>
> The app needs runFullTrust to run as a medium integrity desktop process and use Win32 APIs that are not available to a sandboxed app: EnumWindows and DwmGetWindowAttribute to read the position, size and stacking order of top-level windows, layered window styles for the transparent overlay, and Shell_NotifyIcon for its notification area icon.
>
> The app does not request administrator rights. It does not read window titles or keystrokes, does not move or close other windows, and does not install services or drivers. Coarse downsampled luminance diffs (256x256-pixel tiles) are computed purely in memory so the cat can glance toward nearby motion; no screen data or window information is ever stored or sent anywhere.

## 審査担当者への注記

> The app has no main window. After launch, a cat appears on the primary screen, on a window edge or the taskbar. Keep the taskbar at the bottom and open one or two non-maximized windows to see it jump between them. The cat hides while an app is full screen.
>
> Right-click the cat icon in the notification area (it may be in the overflow menu) to try actions or quit. The last item, 「終了」, quits the app.
>
> No account is needed. Optionally, 「nekomu.petに接続…」 opens https://nekomu.pet in the default browser. Adopt a cat there, check that both sides show the same six-digit number, and allow the request. The app then shows that cat.

## 年齢区分の回答案

質問の文面は変わることがあるので、実際の画面で確かめて答える。

- 暴力、性的な内容、薬物、賭け、不適切な言葉: なし
- アプリ内購入、広告: なし
- 位置情報の共有: なし
- 利用者どうしのやり取り: アプリ自体にはなし。連携先のnekomu.petでは、公開を選んだ家に限り、利用者が付けた猫の名前が統計ページに載る

## 提出前に必要な作業

- [ ] 会社アカウントの登録とアプリ名の予約
- [ ] `Identity/Name`、`Publisher`、`PublisherDisplayName`をマニフェストに反映
- [x] 問い合わせ先を決める
- [x] 利用者が自分で家を削除できるようにする
- [x] 2年間使われなかった家を自動で削除する（対象が出るのは早くて2028年12月）
- [x] プライバシーポリシーをnekomu.petで公開する
- [ ] アプリからもポリシーを開けるようにする
- [ ] スクリーンショットの撮影
- [ ] Windows App Certification Kitでの確認
- [ ] 限定公開版で、インストール、更新、削除を確認
