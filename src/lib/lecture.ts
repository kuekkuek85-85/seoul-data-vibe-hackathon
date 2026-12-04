// 수업 자료 주소 도우미. PDF 변환(pdf.js)은 무거워서 lecturePdf.ts로 따로 둔다.
export const isOfficeFile = (url: string) => /\.pptx?$/i.test(url.split("?")[0]);

/** 공개 주소의 PPT/PPTX를 Microsoft Office 온라인 뷰어로 연다 */
export const officeViewerUrl = (url: string) => `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}`;
