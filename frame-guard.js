/* يمنع فتح النظام داخل موقع آخر (إطار مخفي) */
(function(){try{if(window.top!==window.self){document.documentElement.style.display="none";window.top.location.replace(window.self.location.href);}}catch(e){document.documentElement.style.display="none";}})();
