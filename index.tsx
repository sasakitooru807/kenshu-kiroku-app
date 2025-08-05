
import React, { useState, useRef, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { GoogleGenAI } from "@google/genai";

// --- START: Web Speech API Type Definitions for TypeScript ---
// These definitions are added to provide types for the Web Speech API
// and fix errors related to 'SpeechRecognition' not being found.

interface SpeechRecognitionErrorEvent extends Event {
  readonly error: string;
  readonly message: string;
}

interface SpeechRecognitionEvent extends Event {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultList;
}

interface SpeechRecognitionResultList {
  readonly length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
  readonly transcript: string;
  readonly confidence: number;
}

interface SpeechRecognition extends EventTarget {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: (event: SpeechRecognitionEvent) => void;
  onerror: (event: SpeechRecognitionErrorEvent) => void;
  onstart: () => void;
  onend: () => void;
  start(): void;
  stop(): void;
}

declare global {
  interface Window {
    SpeechRecognition: { new (): SpeechRecognition };
    webkitSpeechRecognition: { new (): SpeechRecognition };
  }
}
// --- END: Web Speech API Type Definitions ---


// ★★★ ステップ1でコピーしたGoogle Apps ScriptのウェブアプリURLをここに貼り付けてください ★★★
const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyrU83Drvyzk1LY9b-erjUfC-FnBpN5S5EB9anKAj6jR5XGVdthaYXxtD_B7OvMmv9nyA/exec";

const App = () => {
  const [schoolName, setSchoolName] = useState('');
  const [traineeName, setTraineeName] = useState('');
  const [email, setEmail] = useState('');
  const [trainingDate, setTrainingDate] = useState('');
  const [trainingPeriod, setTrainingPeriod] = useState('');
  const [trainingHours, setTrainingHours] = useState('');
  const [mentorType, setMentorType] = useState('');
  const [mentorName, setMentorName] = useState('');
  const [participants, setParticipants] = useState('');
  const [domain, setDomain] = useState('');
  const [trainingItem, setTrainingItem] = useState('');
  const [reflection, setReflection] = useState('');
  
  const [loading, setLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);

  const [responseMessage, setResponseMessage] = useState('');
  const [apiError, setApiError] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const transcriptRef = useRef('');
  const isSpeechRecognitionSupported = typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);


  const validateForm = () => {
    const errors: Record<string, string> = {};
    if (!schoolName) errors.schoolName = "学校名を入力してください";
    if (!traineeName) errors.traineeName = "研修者名を入力してください";
    if (!email) {
      errors.email = "メールアドレスを入力してください";
    } else if (!/\S+@\S+\.\S+/.test(email)) {
      errors.email = "有効なメールアドレスの形式で入力してください";
    }
    if (!trainingDate) errors.trainingDate = "研修日を選択してください";
    if (!trainingPeriod) errors.trainingPeriod = "研修時間を選択してください";
    if (!trainingHours) errors.trainingHours = "研修時数を選択してください";
    if (!mentorType) errors.mentorType = "指導者を選択してください";
    if (!mentorName) errors.mentorName = "指導者名を入力してください";
    if (!domain) errors.domain = "領域を選択してください";
    if (!trainingItem) errors.trainingItem = "研修項目を入力してください";
    if (!reflection) errors.reflection = "ふりかえりを入力してください";
    return errors;
  };
  
  const handleInputChange = (setter: React.Dispatch<React.SetStateAction<string>>, fieldName: string, value: string) => {
    setter(value);
    if (formErrors[fieldName]) {
      const newErrors = { ...formErrors };
      delete newErrors[fieldName];
      setFormErrors(newErrors);
    }
  };

  const handleToggleRecording = () => {
    if (!isSpeechRecognitionSupported) {
        alert('お使いのブラウザは音声認識をサポートしていません。');
        return;
    }
    if (isRecording) {
      // 録音を停止し、onendハンドラが結果を処理します
      recognitionRef.current?.stop();
    } else {
      // 録音を開始します
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      recognitionRef.current = new SpeechRecognition();
      const recognition = recognitionRef.current;
      
      recognition.lang = 'ja-JP';
      recognition.continuous = true; // 手動で停止するまで録音を継続
      recognition.interimResults = false;

      transcriptRef.current = ''; // 新しい録音のために文字起こしをリセット

      recognition.onstart = () => {
        setIsRecording(true);
        setApiError('');
        setReflection('録音中です...話し終えたら停止ボタンを押してください。');
      };
      
      recognition.onresult = (event) => {
        // 新しい確定した結果をすべて文字起こしに追加
        let newTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
            newTranscript += event.results[i][0].transcript;
        }
        transcriptRef.current += newTranscript;
      };

      recognition.onerror = (event) => {
        console.error("Speech recognition error", event.error);
        setApiError(`音声認識エラー: ${event.error}。ページを再読み込みするか、手動で入力してください。`);
        setIsRecording(false);
        setIsSummarizing(false);
        setReflection(''); // メッセージをクリア
      };

      recognition.onend = async () => {
        setIsRecording(false);
        
        // 文字起こしが空の場合は何もしない
        if (!transcriptRef.current.trim()) {
            setReflection(''); // 「録音中...」のメッセージをクリア
            return;
        }

        setIsSummarizing(true);
        setReflection('AIが要約中...');
        try {
          const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
          const prompt = `以下の研修の振り返り内容を、最も重要なポイントを抽出し、100文字程度で簡潔に要約してください。\n\n「${transcriptRef.current}」`;
          const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
          });
          handleInputChange(setReflection, 'reflection', response.text);
        } catch (error) {
          console.error("Summarization failed:", error);
          setApiError('要約に失敗しました。文字起こし結果を代わりに表示します。');
          setReflection(transcriptRef.current);
        } finally {
          setIsSummarizing(false);
        }
      };

      recognition.start();
    }
  };


  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const newErrors = validateForm();
    if (Object.keys(newErrors).length > 0) {
      setFormErrors(newErrors);
      return;
    }

    setLoading(true);
    setResponseMessage('');
    setApiError('');
    setFormErrors({});

    const submissionTime = new Date();
    const formattedTime = `${submissionTime.getFullYear()}-${String(submissionTime.getMonth() + 1).padStart(2, '0')}-${String(submissionTime.getDate()).padStart(2, '0')} ${String(submissionTime.getHours()).padStart(2, '0')}:${String(submissionTime.getMinutes()).padStart(2, '0')}`;

    let geminiMessage = '';

    try {
      // ステップ1: Gemini APIで受領確認メッセージを生成
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const prompt = `以下の研修記録を受け付けました。内容を確認し、受領確認メッセージを生成してください。

- 研修者名: ${traineeName}
- メールアドレス: ${email}
- 学校名: ${schoolName}
- 研修日: ${trainingDate}
- 研修時間: ${trainingPeriod}
- 研修時数: ${trainingHours}時間
- 指導者: ${mentorType}
- 指導者名: ${mentorName}
- 参加者（指導者以外）: ${participants || 'なし'}
- 領域: ${domain}
- 研修項目: ${trainingItem}
- ふりかえり: ${reflection}

確認メッセージは以下の形式で生成してください：
「【研修記録受領のお知らせ】
${traineeName}様

お疲れ様です。
以下の内容で研修記録を確かに受け付けました。

--------------------
研修者名： ${traineeName}
メールアドレス： ${email}
学校名： ${schoolName}
研修日： ${trainingDate}
研修時間： ${trainingPeriod}
研修時数： ${trainingHours}時間
指導者： ${mentorType}（${mentorName}）
参加者： ${participants || 'なし'}
領域： ${domain}
研修項目： ${trainingItem}
ふりかえり： ${reflection}
--------------------

ご対応ありがとうございました。」`;
      
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
      });

      geminiMessage = response.text;

      // ステップ2: Google Apps Scriptにデータを送信してスプレッドシートに保存
      if (!SCRIPT_URL || !SCRIPT_URL.startsWith('https://script.google.com/')) {
        throw new Error("Google Apps ScriptのURLが設定されていません。AIによる確認は完了しましたが、記録はスプレッドシートに保存されませんでした。");
      }

      const formData = new URLSearchParams();
      formData.append('inputTime', formattedTime);
      formData.append('schoolName', schoolName);
      formData.append('traineeName', traineeName);
      formData.append('email', email);
      formData.append('trainingDate', trainingDate);
      formData.append('trainingPeriod', trainingPeriod);
      formData.append('trainingHours', trainingHours);
      formData.append('mentorType', mentorType);
      formData.append('mentorName', mentorName);
      formData.append('participants', participants);
      formData.append('domain', domain);
      formData.append('trainingItem', trainingItem);
      formData.append('reflection', reflection);


      const sheetResponse = await fetch(SCRIPT_URL, {
        method: 'POST',
        body: formData,
      });
      
      if (!sheetResponse.ok) {
        throw new Error(`スプレッドシートへの保存リクエストに失敗しました (HTTPステータス: ${sheetResponse.status})。Apps Scriptのデプロイ設定（アクセス権が「全員」になっているか）を確認してください。`);
      }

      const sheetResult = await sheetResponse.json();

      if (sheetResult.status !== 'success') {
        const backendErrorMessage = sheetResult.message || '不明なApps Scriptエラー';

        if (
          backendErrorMessage.includes("指定されたIDのスプレッドシートが見つかりません") ||
          backendErrorMessage.includes("Cannot read properties of null (reading 'getSheetByName')")
        ) {
          const specificIdError = `Google Apps Script側でエラーが発生しました。
エラー内容: **スプレッドシートが見つかりません。**
(GASからの技術的なエラー: \`${backendErrorMessage}\`)

これは、GASコード内の \`SPREADSHEET_ID\` に、**誤ってウェブアプリのURLを貼り付けている**か、IDそのものが間違っている場合に発生します。

【解決策】
**スプレッドシートのID**を正しく設定してください。

❌ **間違いの例（ウェブアプリのURL）:**
\`"https://script.google.com/macros/s/AKfyc..."\`

✅ **正しい例（スプレッドシートのID）:**
\`"1QO6bgr8WoEExcxSCkbRC_9OUlfJuX3m8vmrSZNhasyQ"\`

スプレッドシートのIDは、ブラウザのURLの \`/d/\` と \`/edit\` の間にある長い文字列です。
もう一度、以下の手順でGASを修正してください。

1. **スプレッドシートのURL**から、正しい**ID**をコピーします。
2. Apps Scriptエディタで、以下のコードを \`doPost\` 関数に貼り付け直します。
3. \`SPREADSHEET_ID\` と \`SHEET_NAME\` をあなたの情報に正しく書き換えます。
4. 【最重要】保存後、必ず「デプロイ」→「新しいデプロイ」を実行してください。

\`\`\`javascript
function doPost(e) {
  try {
    // --- ▼ 設定項目 ▼ ---
    // ★★★ここに「スプレッドシートのID」を貼り付けます。「ウェブアプリのURL」ではありません！★★★
    var SPREADSHEET_ID = "ここにIDを貼り付け"; 
    var SHEET_NAME = "シート1"; // 実際のシート名と完全に一致させてください
    // --- ▲ 設定項目 ▲ ---

    var spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    if (!spreadsheet) {
      // このエラーは、IDが間違っているか、ウェブアプリのURLを誤って貼り付けた場合に発生します。
      throw new Error("指定されたIDのスプレッドシートが見つかりません。IDが正しいか、ウェブアプリのURLを貼り付けていないか確認してください。");
    }
    
    var sheet = spreadsheet.getSheetByName(SHEET_NAME);
    if (!sheet) {
      throw new Error("シート名「" + SHEET_NAME + "」が見つかりません。シート名が正しいか、大文字・小文字・スペースを含めて確認してください。");
    }

    var params = e.parameter;
    sheet.appendRow([
      params.inputTime,     // A列: 記入日時
      params.email,         // B列: メールアドレス
      params.schoolName,    // C列: 学校名
      params.traineeName,   // D列: 研修者名
      params.trainingDate,  // E列: 研修日
      params.trainingPeriod,// F列: 研修時間
      params.trainingHours, // G列: 研修時数
      params.mentorType,    // H列: 指導者
      params.mentorName,    // I列: 指導者名
      params.participants,  // J列: 参加者
      params.domain,        // K列: 領域
      "",                   // L列
      "",                   // M列
      "",                   // N列
      "",                   // O列
      "",                   // P列
      "",                   // Q列
      "",                   // R列
      params.reflection,    // S列: ふりかえり
      params.trainingItem   // T列: 研修項目
    ]);

    return ContentService.createTextOutput(JSON.stringify({ status: 'success' }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (error) {
    console.error("doPost Error: " + error.toString());
    return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: error.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
\`\`\``;
            throw new Error(`スプレッドシートへの保存に失敗しました: ${specificIdError}`);
        } else {
             const genericError = `Google Apps Script側でエラーが発生しました。
エラー内容: ${backendErrorMessage}
             
【GASの確認】
問題が解決しない場合は、GASのデバッグ機能強化版スクリプトを再度お試しください。
(エラーメッセージに表示されているスクリプトをコピー＆ペーストしてください)`;
             throw new Error(`スプレッドシートへの保存に失敗しました: ${genericError}`);
        }
      }
      
      // 全て成功した場合
      setResponseMessage(geminiMessage + "\n\n✅ 記録をスプレッドシートに正常に保存しました。");
      setSchoolName('');
      setTraineeName('');
      setEmail('');
      setTrainingDate('');
      setTrainingPeriod('');
      setTrainingHours('');
      setMentorType('');
      setMentorName('');
      setParticipants('');
      setDomain('');
      setTrainingItem('');
      setReflection('');

    } catch (e) {
      console.error(e);
      const errorMessage = e instanceof Error ? e.message : '不明なエラーが発生しました。';
      // Geminiのメッセージが生成済みであれば、それを表示しつつエラーを追記
      if (geminiMessage) {
        setResponseMessage(geminiMessage);
        setApiError(`⚠️ AIによる確認は完了しましたが、保存中にエラーが発生しました: ${errorMessage}`);
      } else {
        setApiError(`エラーが発生しました: ${errorMessage}`);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <h1 id="form-heading">研修記録フォーム</h1>
      <form onSubmit={handleSubmit} aria-labelledby="form-heading" noValidate>
        <div className="form-group">
          <label htmlFor="schoolName">学校名</label>
          <input
            type="text"
            id="schoolName"
            name="schoolName"
            value={schoolName}
            onChange={(e) => handleInputChange(setSchoolName, 'schoolName', e.target.value)}
            placeholder="例: 〇〇市立△△中学校"
            aria-label="学校名"
            required
            disabled={loading}
            className={formErrors.schoolName ? 'input-error' : ''}
          />
          {formErrors.schoolName && <span className="error-message">{formErrors.schoolName}</span>}
        </div>
        <div className="form-group">
          <label htmlFor="traineeName">研修者名</label>
          <input
            type="text"
            id="traineeName"
            name="traineeName"
            value={traineeName}
            onChange={(e) => handleInputChange(setTraineeName, 'traineeName', e.target.value)}
            placeholder="例: 山田 太郎"
            aria-label="研修者名"
            required
            disabled={loading}
            className={formErrors.traineeName ? 'input-error' : ''}
          />
          {formErrors.traineeName && <span className="error-message">{formErrors.traineeName}</span>}
        </div>
        <div className="form-group">
          <label htmlFor="email">メールアドレス</label>
          <input
            type="email"
            id="email"
            name="email"
            value={email}
            onChange={(e) => handleInputChange(setEmail, 'email', e.target.value)}
            placeholder="例: user@example.com"
            aria-label="メールアドレス"
            required
            disabled={loading}
            className={formErrors.email ? 'input-error' : ''}
          />
          {formErrors.email && <span className="error-message">{formErrors.email}</span>}
        </div>
        <div className="form-group">
          <label htmlFor="trainingDate">研修日</label>
          <input
            type="date"
            id="trainingDate"
            name="trainingDate"
            value={trainingDate}
            onChange={(e) => handleInputChange(setTrainingDate, 'trainingDate', e.target.value)}
            aria-label="研修日"
            required
            disabled={loading}
            className={formErrors.trainingDate ? 'input-error' : ''}
          />
          {formErrors.trainingDate && <span className="error-message">{formErrors.trainingDate}</span>}
        </div>
        <div className="form-group">
          <label htmlFor="trainingPeriod">研修時間</label>
          <select
            id="trainingPeriod"
            name="trainingPeriod"
            value={trainingPeriod}
            onChange={(e) => handleInputChange(setTrainingPeriod, 'trainingPeriod', e.target.value)}
            aria-label="研修時間"
            required
            disabled={loading}
            className={formErrors.trainingPeriod ? 'input-error' : ''}
          >
            <option value="" disabled>選択してください</option>
            <option value="1校時">1校時</option>
            <option value="2校時">2校時</option>
            <option value="3校時">3校時</option>
            <option value="4校時">4校時</option>
            <option value="5校時">5校時</option>
            <option value="6校時">6校時</option>
            <option value="放課後">放課後</option>
          </select>
          {formErrors.trainingPeriod && <span className="error-message">{formErrors.trainingPeriod}</span>}
        </div>
        <div className="form-group">
          <label htmlFor="trainingHours">研修時数</label>
          <select
            id="trainingHours"
            name="trainingHours"
            value={trainingHours}
            onChange={(e) => handleInputChange(setTrainingHours, 'trainingHours', e.target.value)}
            aria-label="研修時数"
            required
            disabled={loading}
            className={formErrors.trainingHours ? 'input-error' : ''}
          >
            <option value="" disabled>選択してください</option>
            <option value="1">1</option>
            <option value="2">2</option>
            <option value="3">3</option>
          </select>
          {formErrors.trainingHours && <span className="error-message">{formErrors.trainingHours}</span>}
        </div>
        <div className="form-group">
          <label htmlFor="mentorType">指導者</label>
          <select
            id="mentorType"
            name="mentorType"
            value={mentorType}
            onChange={(e) => handleInputChange(setMentorType, 'mentorType', e.target.value)}
            aria-label="指導者"
            required
            disabled={loading}
            className={formErrors.mentorType ? 'input-error' : ''}
          >
            <option value="" disabled>選択してください</option>
            <option value="初任研コーディネーター">初任研コーディネーター</option>
            <option value="校長">校長</option>
            <option value="副校長">副校長</option>
            <option value="教頭">教頭</option>
            <option value="主幹">主幹</option>
            <option value="教務主任">教務主任</option>
            <option value="研修リーダー">研修リーダー</option>
            <option value="校内指導教員">校内指導教員</option>
          </select>
          {formErrors.mentorType && <span className="error-message">{formErrors.mentorType}</span>}
        </div>
        <div className="form-group">
          <label htmlFor="mentorName">指導者名</label>
          <input
            type="text"
            id="mentorName"
            name="mentorName"
            value={mentorName}
            onChange={(e) => handleInputChange(setMentorName, 'mentorName', e.target.value)}
            placeholder="例: 鈴木 一郎"
            aria-label="指導者名"
            required
            disabled={loading}
            className={formErrors.mentorName ? 'input-error' : ''}
          />
          {formErrors.mentorName && <span className="error-message">{formErrors.mentorName}</span>}
        </div>
        <div className="form-group">
          <label htmlFor="participants">参加者（指導者以外）</label>
          <input
            type="text"
            id="participants"
            name="participants"
            value={participants}
            onChange={(e) => setParticipants(e.target.value)}
            placeholder="（任意）例: 佐藤 花子、田中 実"
            aria-label="参加者（指導者以外）"
            disabled={loading}
          />
        </div>
        <div className="form-group">
          <label htmlFor="domain">領域</label>
          <select
            id="domain"
            name="domain"
            value={domain}
            onChange={(e) => handleInputChange(setDomain, 'domain', e.target.value)}
            aria-label="領域"
            required
            disabled={loading}
            className={formErrors.domain ? 'input-error' : ''}
          >
            <option value="" disabled>選択してください</option>
            <option value="①基礎的要素">①基礎的要素</option>
            <option value="②学級経営">②学級経営</option>
            <option value="③教科指導">③教科指導</option>
            <option value="④道徳教育">④道徳教育</option>
            <option value="⑤総合的な学習">⑤総合的な学習</option>
            <option value="⑥特別活動">⑥特別活動</option>
            <option value="⑦生徒指導">⑦生徒指導</option>
          </select>
          {formErrors.domain && <span className="error-message">{formErrors.domain}</span>}
        </div>
        <div className="form-group">
          <label htmlFor="trainingItem">研修項目</label>
          <input
            type="text"
            id="trainingItem"
            name="trainingItem"
            value={trainingItem}
            onChange={(e) => handleInputChange(setTrainingItem, 'trainingItem', e.target.value)}
            placeholder="例: 研究授業の指導案作成"
            aria-label="研修項目"
            required
            disabled={loading}
            className={formErrors.trainingItem ? 'input-error' : ''}
          />
          {formErrors.trainingItem && <span className="error-message">{formErrors.trainingItem}</span>}
        </div>
        <div className="form-group">
          <label htmlFor="reflection">ふりかえり (S列)</label>
          <textarea
            id="reflection"
            name="reflection"
            value={reflection}
            onChange={(e) => handleInputChange(setReflection, 'reflection', e.target.value)}
            placeholder="音声入力ボタンを押して話すか、ここに直接100文字程度で入力してください。"
            rows={5}
            aria-label="ふりかえり"
            required
            disabled={loading || isRecording || isSummarizing}
            className={formErrors.reflection ? 'input-error' : ''}
          />
          {formErrors.reflection && <span className="error-message">{formErrors.reflection}</span>}
          {isSpeechRecognitionSupported && (
            <button
              type="button"
              onClick={handleToggleRecording}
              disabled={loading || isSummarizing}
              className={`voice-btn ${isRecording ? 'recording' : ''}`}
              aria-label={isRecording ? '録音を停止' : '音声入力を開始'}
            >
              {isRecording ? '■ 録音中...' : '● 音声入力'}
            </button>
          )}
          {isSummarizing && <span className="info-message">AIが要約しています...</span>}
        </div>
        <button type="submit" disabled={loading || isRecording || isSummarizing}>
          {loading ? '送信中...' : '送信'}
        </button>
      </form>
      {responseMessage && (
        <div className="response-area success" role="alert" style={{ whiteSpace: 'pre-wrap' }}>
          {responseMessage}
        </div>
      )}
      {apiError && (
        <div className="response-area error" role="alert" style={{ whiteSpace: 'pre-wrap' }}>
          {apiError}
        </div>
      )}
    </>
  );
};

const container = document.getElementById('root');
if (container) {
    const root = createRoot(container);
    root.render(<App />);
}