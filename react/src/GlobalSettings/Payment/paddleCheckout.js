var scriptPromise;
var initializedToken = null;

function loadPaddleScript() {
  if (window.Paddle) return Promise.resolve(window.Paddle);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise(function (resolve, reject) {
    var script = document.createElement("script");
    script.src = "https://cdn.paddle.com/paddle/v2/paddle.js";
    script.async = true;
    script.onload = function () {
      if (window.Paddle) resolve(window.Paddle);
      else reject(new Error("Paddle.js did not initialize"));
    };
    script.onerror = function () {
      scriptPromise = null;
      reject(new Error("Paddle.js could not be loaded"));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

export function initializePaddle(clientToken) {
  return loadPaddleScript().then(function (paddle) {
    if (initializedToken && initializedToken !== clientToken) {
      throw new Error("Paddle.js was initialized with a different token");
    }
    if (!initializedToken) {
      paddle.Initialize({
        token: clientToken,
        eventCallback: function (event) {
          window.dispatchEvent(new CustomEvent("branzy:paddle-event", { detail: event }));
        },
      });
      initializedToken = clientToken;
    }
    return paddle;
  });
}

export function openPaddleCheckout(checkout) {
  return initializePaddle(checkout.clientToken).then(function (paddle) {
    paddle.Checkout.open({
      items: [{ priceId: checkout.priceId, quantity: 1 }],
      customData: checkout.customData,
      customer: checkout.customerEmail ? { email: checkout.customerEmail } : undefined,
      settings: { displayMode: "overlay" },
    });
  });
}
