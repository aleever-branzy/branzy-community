(function () {
  var status = document.getElementById("payment-status");
  if (!window.Paddle || !window.BRANZY_PADDLE_CLIENT_TOKEN) {
    status.textContent = "Unable to open checkout. Please try again later.";
    return;
  }
  window.Paddle.Initialize({
    token: window.BRANZY_PADDLE_CLIENT_TOKEN,
    eventCallback: function (event) {
      if (event.name === "checkout.completed") {
        status.textContent = "Payment completed. You may return to Branzy.";
      } else if (event.name === "checkout.closed") {
        status.textContent = "Checkout closed. You may return to Branzy.";
      }
    },
  });
  if (!new URLSearchParams(window.location.search).has("_ptxn")) {
    status.textContent = "Open the payment link sent to you to continue.";
  }
})();
