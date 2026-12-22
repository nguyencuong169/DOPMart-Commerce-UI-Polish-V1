<template>
<svg xmlns="http://www.w3.org/2000/svg" class="symbols" aria-hidden="true">
 <!-- The accent relief only paints outside the original glyph silhouette. -->
 <filter id="dop-depth-relief" x="-15%" y="-20%" width="130%" height="140%" color-interpolation-filters="sRGB">
  <feMorphology in="SourceGraphic" operator="dilate" radius="1.15" result="outline" />
  <feOffset in="outline" dx=".6" dy=".9" result="offset-edge" />
  <feGaussianBlur in="offset-edge" stdDeviation=".4" result="soft-edge" />
  <feComposite in="soft-edge" in2="SourceAlpha" operator="out" />
 </filter>
 <!-- The rim follows the upper left of each glyph; the center stays clear. -->
 <filter id="dop-depth-glass-rim" x="-6%" y="-8%" width="112%" height="116%" color-interpolation-filters="sRGB">
  <feOffset in="SourceAlpha" dx="1.2" dy="1.65" result="shifted-mask" />
  <feComposite in="SourceGraphic" in2="shifted-mask" operator="out" />
 </filter>
 <symbol id="clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></symbol>
 <symbol id="heart" viewBox="0 0 24 24"><path d="M12 21 3.7 12.5C-1 7.6 5 0 10.5 4.5L12 6l1.5-1.5C19 0 25 7.6 20.3 12.5Z"/></symbol>
 <symbol id="bell" viewBox="0 0 24 24"><path d="M4 17h16l-2-4V9a6 6 0 0 0-12 0v4l-2 4Zm6 3q2 2 4 0M12 3V1"/></symbol>
 <symbol id="brush-arrow" viewBox="0 0 166 48">
  <g fill="currentColor" stroke="none">
   <path d="M3 29C20 43 55 32 57 17C59 5 39 12 35 25C26 54 86 21 106 17Q129 12 155 17L155 20C131 16 114 19 91 27C72 34 32 52 32 30C32 12 59 1 60 15C61 34 17 47 3 29Z"/>
   <path d="M134 4C142 10 151 14 161 16Q165 17 161 20C151 24 139 32 132 41Q132 33 153 19C143 15 136 10 134 4Z"/>
   <path d="M63 42Q97 25 121 24Q100 28 78 39Q66 44 63 42Z"/>
  </g>
 </symbol>
 <symbol id="logo" viewBox="0 0 246 56">
  <circle cx="26.5" cy="24" r="21.5" fill="#ec1937" stroke="white" stroke-width="3.7"/>
  <circle cx="15.5" cy="41" r="10" fill="none" stroke="white" stroke-width="3.6"/>
  <g fill="var(--logo-wordmark, white)" transform="translate(63,12) skewX(-12)" fill-rule="evenodd">
   <path d="M0 1H15Q23 1 23 9V18Q23 26 15 26H0ZM7 7V20H13Q16 20 16 17V10Q16 7 13 7Z M25 9Q25 1 33 1H41Q49 1 49 9V18Q49 26 41 26H33Q25 26 25 18ZM32 10V17Q32 20 35 20H39Q42 20 42 17V10Q42 7 39 7H35Q32 7 32 10ZM51 1H67Q74 1 74 8V12Q74 19 67 19H58V26H51ZM58 7V13H65Q67 13 67 11V9Q67 7 65 7Z"/>
   <path d="M81 26V1H90L95 13 100 1H109V26H102V12L97 23H93L88 12V26ZM110 26 118 1H130L138 26H130L129 22H119L118 26ZM121 16H127L124 6ZM139 26V1H154Q162 1 162 8V12Q162 17 158 18L163 26H155L151 19H146V26ZM146 7V13H153Q155 13 155 11V9Q155 7 153 7Z" transform="translate(9,0) scale(.92,1)"/>
   <path d="M159 1H178V7H172V26H165V7H159Z"/>
  </g>
 </symbol>
 <symbol id="dots" viewBox="0 0 24 24"><path stroke-width="3.2" d="M5 12h.01M12 12h.01M19 12h.01"/></symbol>
<symbol id="select-team" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></symbol>
<symbol id="edit-name" viewBox="0 0 24 24"><path d="m4 16 12-12a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4"/></symbol>
<symbol id="flask" viewBox="0 0 20 70"><path fill="currentColor" d="M6.2 2h7.6v5h-1v4q0 3.2 3.1 6 3 3.3 3 10.5V65q0 3-3.6 3H4.7q-3.6 0-3.6-3V27.5q0-7.2 3-10.5 3.1-2.8 3.1-6V7h-1Z"/></symbol>
 <symbol id="shelf-filters-icon" viewBox="0 0 24 24"><path d="M4 7h6m4 0h6M4 17h10m4 0h2"/><circle cx="12" cy="7" r="2"/><circle cx="16" cy="17" r="2"/></symbol>
 <symbol id="search" viewBox="0 0 24 24"><circle cx="10.6" cy="10.6" r="7.3"/><path d="m16.1 16.1 5.1 5.1"/></symbol>
 <symbol id="bag" viewBox="0 0 24 24"><path d="M4.3 7.4h15.4l1.2 12a1.8 1.8 0 0 1-1.8 2H4.9a1.8 1.8 0 0 1-1.8-2Z"/><path d="M8 9.5V6.3a4 4 0 1 1 8 0v3.2"/></symbol>
 <symbol id="people" viewBox="0 0 24 24"><circle cx="9" cy="7.5" r="3.6"/><path d="M2 20v-1.8c0-2.5 2.4-4.1 5.2-4.1h3.6c2.8 0 5.2 1.6 5.2 4.1V20M16 4a3.6 3.6 0 0 1 0 7m2 3.4c2.3.5 4 1.9 4 4V20"/></symbol>
 <symbol id="close" viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6"/></symbol>
 <symbol id="plus" viewBox="0 0 24 24"><path d="M5 12h14M12 5v14"/></symbol>
 <symbol id="minus" viewBox="0 0 24 24"><path d="M5 12h14"/></symbol>
 <symbol id="flag" viewBox="0 0 24 24"><path d="M5 21V4m0 0h12l-2.5 4 2.5 4H5"/></symbol>
 <symbol id="comment" viewBox="0 0 24 24"><path d="M4 5h16v11H10l-5 4v-4H4Z"/></symbol>
 <symbol id="reply" viewBox="0 0 24 24"><path d="m9 7-5 5 5 5M4 12h10a6 6 0 0 1 6 6v1"/></symbol>
 <symbol id="send" viewBox="0 0 24 24"><path d="M3 11 21 3l-8 18-2-8Z"/></symbol>
 <symbol id="tick" viewBox="0 0 24 24"><path d="m4 12 5 5 11-11"/></symbol>
 <symbol id="copy" viewBox="0 0 24 24"><rect x="8" y="8" width="13" height="13" rx="3"/><path d="M15.5 4.2A2.5 2.5 0 0 0 13 3H6a3 3 0 0 0-3 3v7a2.5 2.5 0 0 0 2 2.5"/></symbol>
 <symbol id="trash" viewBox="0 0 24 24"><path d="M3 6h18M9 6V3h6v3M5 6l1 13.2A2 2 0 0 0 8 21h8a2 2 0 0 0 2-1.8L19 6M10 10v7m4-7v7"/></symbol>
 <symbol id="store" viewBox="0 0 24 24"><path d="M4 12v9h16v-9M5 3h14l3 6a3.3 3.3 0 0 1-6.6 0 3.4 3.4 0 0 1-6.8 0A3.3 3.3 0 0 1 2 9ZM9 21v-6h6v6"/></symbol>
 <symbol id="bookmark" viewBox="0 0 24 24"><path d="M6 4h12v16l-6-4-6 4z"/></symbol>
 <symbol id="ticket" viewBox="0 0 24 24"><path d="M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4Zm11 0v2m0 3v2m0 3v2"/></symbol>
 <symbol id="board" viewBox="0 0 24 24"><path d="M4.5 9H8l11-5v15L8 14H4.5A2.5 2.5 0 0 1 2 11.5 2.5 2.5 0 0 1 4.5 9ZM8 9v5m-3 0 1.5 6h3L8 14m13-4a2.4 2.4 0 0 1 0 3"/></symbol>
 <symbol id="share" viewBox="0 0 24 24"><circle cx="5" cy="12" r="2.6"/><circle cx="18" cy="5" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M7.4 10.7 15.6 6.3M7.4 13.3l8.2 4.4"/></symbol>
 <symbol id="info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/><path d="M12 11v5.5M12 7.6v.1"/></symbol>
 <symbol id="grid" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></symbol>
 <symbol id="play" viewBox="0 0 24 24"><path d="M6.8 4.8a1 1 0 0 1 1.5-.86l12 7.2a1 1 0 0 1 0 1.72l-12 7.2a1 1 0 0 1-1.5-.86Z" fill="currentColor" stroke="none"/></symbol>
 <symbol id="cart" viewBox="0 0 24 24"><path d="M2 3.8h3l2.4 11a1.8 1.8 0 0 0 1.8 1.45h8.5a1.8 1.8 0 0 0 1.75-1.38l1.85-7.6H6"/><circle cx="9" cy="20.4" r=".9" fill="currentColor"/><circle cx="18" cy="20.4" r=".9" fill="currentColor"/></symbol>
 <symbol id="add-cart" viewBox="0 0 24 24"><path d="M1.8 4H5l2.3 10.6a2 2 0 0 0 2 1.6h8.4a2 2 0 0 0 1.9-1.5L21.4 7M10 8h7m-3.5-3.5v7"/><circle cx="9" cy="20.4" r=".9" fill="currentColor"/><circle cx="18" cy="20.4" r=".9" fill="currentColor"/></symbol>
 <symbol id="menu-icon" viewBox="0 0 24 24"><path d="M3 6h18M3 12h18M3 18h12"/></symbol>
 <symbol id="gallery" viewBox="0 0 24 24"><rect x="6.5" y="4" width="11" height="16" rx="2"/><path d="M2 6.5v11m20-11v11"/></symbol>
 <symbol id="spark" viewBox="0 0 24 24"><path d="M12 2c0 6-4 10-10 10 6 0 10 4 10 10 0-6 4-10 10-10-6 0-10-4-10-10Z"/></symbol>
 <symbol id="discount" viewBox="0 0 24 24"><path d="M18 6 6 18"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/></symbol>
 <symbol id="flame" viewBox="0 0 24 24"><path d="M12 2c2 4 6 6 6 10 1-1 2-2 2-3 2 4 2 7-1 10a9 9 0 0 1-14-1c-2-4 0-7 3-10 0 3 1 3 2 4 0-4 3-6 2-10Z"/></symbol>
 <symbol id="trophy" viewBox="0 0 24 24"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6m12 5h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16m-10-7.34V17c0 .55-.47.98-1.97 1.21C7.85 18.75 7 20.24 7 22m7-7.34V17c0 .55.47.98 1.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0V2Z"/></symbol>
 <symbol id="bundle" viewBox="0 0 24 24"><path d="m3 7 9-4 9 4v10l-9 4-9-4V7Zm0 0 9 4 9-4M12 11v10m-4.5-16 9 4v5"/></symbol>
 <symbol id="snack" viewBox="0 0 24 24"><path d="M4 3h16l-1.5 5v8l1.5 5H4l1.5-5V8ZM5 6h14M5 18h14"/><ellipse cx="12" cy="12" rx="2.6" ry="3.4" transform="rotate(32 12 12)"/></symbol>
 <symbol id="cake" viewBox="0 0 24 24"><path d="M3 10h18v10H3Zm0 0 12.5-6L21 10M3 14c3 3 6-3 9 0s6-3 9 0"/></symbol>
 <symbol id="drink" viewBox="0 0 24 24"><path d="M5 7h14l-2 14H7ZM4 7h16M12 7l2-4 4-1M6 12h12"/></symbol>
 <symbol id="noodles" viewBox="0 0 24 24"><path d="M3 12h18a9 9 0 0 1-18 0Zm6 9h6M8 9c-1.5-1.4 1.5-2.6 0-4m4 4c-1.5-1.4 1.5-2.6 0-4m4 4c-1.5-1.4 1.5-2.6 0-4"/></symbol>
 <symbol id="nut" viewBox="0 0 24 24"><path d="M17 4c-4-2-8 0-8.6 4.4-.3 1.7-1.4 2.2-3 3.3-3.1 2-3.2 6.2-.6 8.6 2.6 2.3 7 1.4 8.5-2.1.8-1.8 1.6-2.5 3.3-3 5.4-1.7 5.8-8.7.4-11.2ZM14 7c-2 1-1.4 2.6-2.2 3.8M7 16l1.4-1"/></symbol>
 <symbol id="vertical" viewBox="0 0 24 24"><path d="M12 4v16"/></symbol>
 <symbol id="download" viewBox="0 0 24 24"><path d="M12 3v11M4 15v5h16v-5"/></symbol>
 <symbol id="orders" viewBox="0 0 24 24"><path d="M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21V3zM9 8h6M9 12h4"/></symbol>
 <symbol id="link" viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7 .3l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7-.3l-3 3a5 5 0 0 0 7 7l2-2"/></symbol>
 <symbol id="edit" viewBox="0 0 24 24"><path d="M4 15 15 4q2-2 4 0l1 1q2 2 0 4L9 20l-6 1zM14 5l5 5M13 21h8"/></symbol>
 <symbol id="lock" viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></symbol>
 <symbol id="person" viewBox="0 0 24 24"><circle cx="12" cy="7.5" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/></symbol>
 <symbol id="home-icon" viewBox="0 0 24 24"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-8H9v8H4a1 1 0 0 1-1-1Z"/></symbol>
</svg>
</template>
