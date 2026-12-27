/*
 * Калькулятор стоимости ремонта для квиза .calc-price__container.
 *
 * Считает ориентировочный бюджет по ответам квиза, показывает результат
 * на финальном шаге и передаёт его вместе с заявкой:
 *   estimate      — итоговый диапазон и ставка за м²;
 *   quiz_summary  — расшифровка выбранных ответов.
 */
(function ($) {
    'use strict';

    var CONTAINER = '.calc-price__container';
    var COMPLETE_FALLBACK = 44.2708333333;

    function toNumber(value, fallback) {
        var n = parseFloat(String(value === undefined || value === null ? '' : value).replace(',', '.'));
        return isFinite(n) ? n : fallback;
    }

    function formatNumber(value) {
        return String(Math.round(Math.abs(value))).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
    }

    function formatRub(value) {
        var rounded = Math.round(value);
        return (rounded < 0 ? '−' : '') + formatNumber(rounded) + '\u00a0₽';
    }

    function formatRange(min, max) {
        return 'от ' + formatRub(min) + ' до ' + formatRub(max);
    }

    function checkedInput($container, name) {
        return $container.find('input[name="' + name + '"]:checked').first();
    }

    function labelOf($input) {
        var $item = $input.closest('.answers-item');
        var $text = $item.find('.answers-item__text');
        if ($text.length) {
            return $.trim($text.text()).replace(/\s+/g, ' ');
        }
        return $.trim(String($input.val() || ''));
    }

    function collect($container) {
        var $repair = checkedInput($container, 'repair_type');
        var $property = checkedInput($container, 'property_type');
        var $area = checkedInput($container, 'area');
        var $condition = checkedInput($container, 'condition');
        var $extras = $container.find('input[name="extras[]"]:checked');
        var $materials = checkedInput($container, 'materials');
        var $timeline = checkedInput($container, 'timeline');
        var $design = checkedInput($container, 'design');

        var repairLabel = labelOf($repair);
        var propertyLabel = labelOf($property);
        var areaLabel = labelOf($area);
        var conditionLabel = labelOf($condition);
        var materialsLabel = labelOf($materials);
        var timelineLabel = labelOf($timeline);
        var designLabel = labelOf($design);

        var extrasLabels = [];
        $extras.each(function () {
            extrasLabels.push(labelOf($(this)));
        });

        var baseRate = toNumber($repair.attr('data-rate'), 0);
        var propertyFactor = toNumber($property.attr('data-factor'), 1);
        var conditionFactor = toNumber($condition.attr('data-factor'), 1);
        var timelineFactor = toNumber($timeline.attr('data-factor'), 1);
        var areaValue = toNumber($area.attr('data-area'), 0);

        var extrasAdd = 0;
        $extras.each(function () {
            extrasAdd += toNumber($(this).attr('data-add-rate'), 0);
        });

        var materialsAdd = toNumber($materials.attr('data-add-rate'), 0);
        var designAdd = toNumber($design.attr('data-add-rate'), 0);

        var baseWithFactors = baseRate * propertyFactor * conditionFactor * timelineFactor;
        var ratePerM2 = baseWithFactors + extrasAdd + materialsAdd + designAdd;
        var total = ratePerM2 * areaValue;
        var min = Math.round(total * 0.92 / 1000) * 1000;
        var max = Math.round(total * 1.08 / 1000) * 1000;

        return {
            baseRate: baseRate,
            propertyFactor: propertyFactor,
            conditionFactor: conditionFactor,
            timelineFactor: timelineFactor,
            areaValue: areaValue,
            extrasAdd: extrasAdd,
            materialsAdd: materialsAdd,
            designAdd: designAdd,
            ratePerM2: ratePerM2,
            total: total,
            min: min,
            max: max,
            labels: {
                repair: repairLabel,
                property: propertyLabel,
                area: areaLabel,
                condition: conditionLabel,
                extras: extrasLabels,
                materials: materialsLabel,
                timeline: timelineLabel,
                design: designLabel
            }
        };
    }

    function isComplete(data) {
        return data.baseRate > 0 && data.areaValue > 0 &&
            !!data.labels.property && !!data.labels.condition &&
            data.labels.extras.length > 0 &&
            !!data.labels.materials && !!data.labels.timeline && !!data.labels.design;
    }

    function render($container) {
        var data = collect($container);
        var $result = $container.find('.quiz-result');
        if (!$result.length) {
            return;
        }

        var $price = $result.find('[data-quiz-price]');
        var $rate = $result.find('[data-quiz-rate]');
        var $details = $result.find('[data-quiz-details]');
        var $estimate = $container.find('input[name="estimate"]');

        $details.empty();

        if (!isComplete(data)) {
            $price.text('—');
            $rate.text('');
            $estimate.val('');
            $container.find('input[name="quiz_summary"]').val('');
            return;
        }

        var priceText = formatRange(data.min, data.max);
        $price.text(priceText);

        var rateText = formatRub(data.ratePerM2) + ' / м²';
        if (data.areaValue > 0) {
            rateText += ' · площадь ' + formatNumber(data.areaValue) + ' м²';
        }
        $rate.text(rateText);

        var rows = [
            ['Тип ремонта', data.labels.repair],
            ['Объект', data.labels.property],
            ['Площадь', data.labels.area],
            ['Состояние', data.labels.condition],
            ['Доп. работы', data.labels.extras.join(', ')],
            ['Материалы', data.labels.materials],
            ['Старт работ', data.labels.timeline],
            ['Дизайн-проект', data.labels.design]
        ];

        $.each(rows, function (_, row) {
            var $li = $('<li></li>');
            $('<span></span>').text(row[0]).appendTo($li);
            $('<b></b>').text(row[1]).appendTo($li);
            $details.append($li);
        });

        $estimate.val(priceText + ' (' + formatRub(data.ratePerM2) + '/м²)');

        var summary = $.map(rows, function (row) {
            return row[0] + ': ' + row[1];
        }).join('\n');
        $container.find('input[name="quiz_summary"]').val(summary);
    }

    function isFinal($container) {
        return $container.hasClass('md-final-step');
    }

    function syncExtras($question) {
        var $inputs = $question.find('input[name="extras[]"]');
        $inputs.each(function () {
            var $input = $(this);
            var $item = $input.closest('[quizMultipleAnswer_JS]');
            if ($input.prop('checked')) {
                $item.addClass('checked');
            } else {
                $item.removeClass('checked');
            }
        });

        var hasChecked = $inputs.filter(':checked').length > 0;
        var $next = $question.find('[data-target-question].next-btn');
        var $wrap = $next.parent();

        if (hasChecked) {
            $question.find('[data-target-question].disabled').removeClass('disabled').parent().removeClass('active');
            $next.removeClass('disabled');
            $wrap.removeClass('active');
        } else {
            $next.addClass('disabled');
            $wrap.addClass('active');
        }
    }

    $(document).on('click', CONTAINER + ' .answers-container.md-multiple-selection [quizMultipleAnswer_JS]', function () {
        var $item = $(this);
        var $question = $item.closest('[data-question-id]');
        var $none = $question.find('[data-extras-none]').first();

        if ($item.is($none)) {
            if ($item.hasClass('checked')) {
                $question.find('[quizMultipleAnswer_JS].checked').not($item).each(function () {
                    $(this).removeClass('checked').find('input').prop('checked', false);
                });
            }
        } else if ($item.hasClass('checked') && $none.hasClass('checked')) {
            $none.removeClass('checked').find('input').prop('checked', false);
        }

        // Синхронизируем флажки и состояние кнопки «Далее» после обработчика main.js.
        syncExtras($question);

        if (isFinal($containerOf($question))) {
            render($containerOf($question));
        }
    });

    function $containerOf($question) {
        return $question.closest(CONTAINER);
    }

    $(document).on('click', '[data-quiz-edit]', function () {
        var $btn = $(this);
        var $container = $btn.closest(CONTAINER);
        var $quiz = $container.find('.calc-price__quiz');
        var count = parseInt($container.attr('data-questions-count'), 10) || 9;
        var progress = Math.round((1 / count) * 100);

        $container.removeClass('md-final-step');
        $container.find('.calc-price__preloader').removeClass('active');
        $container.find('.quiz-question.active').removeClass('active');
        $container.find('.quiz-question[data-question-id="1"]').addClass('active');
        $container.find('[data-question-hint].active').removeClass('active');
        $container.find('[data-question-hint="1"]').addClass('active');

        var $bar = $container.find('.progress-bar');
        $bar.removeClass('md-100-width').css('width', progress + '%');
        $container.find('.progress-text').removeClass('md-white-text');
        $container.find('.progress-text span').html(progress);

        // Если ответы уже выбраны, кнопка «Далее» должна оставаться активной.
        $container.find('.quiz-question[data-question-id="1"]').each(function () {
            var $question = $(this);
            if ($question.find('[quizSingleAnswer_JS].checked').length > 0) {
                $question.find('[data-target-question].next-btn').removeClass('disabled').parent().removeClass('active');
            }
        });

        if ($quiz.length) {
            var headerHeight;
            if ($(window).innerWidth() < 769) {
                headerHeight = ($(window).innerWidth() / 100) * 29.6875;
            } else {
                headerHeight = ($(window).innerWidth() / 100) * 5.2548607461902259590120861797162;
            }
            $('body,html').animate({
                scrollTop: $quiz.offset().top - headerHeight
            }, 400);
        }
    });

    function initContainer($container) {
        if ($container.data('quizCalcReady')) {
            return;
        }
        $container.data('quizCalcReady', true);

        if (isFinal($container)) {
            render($container);
        }

        if (typeof window.MutationObserver !== 'undefined') {
            var observer = new window.MutationObserver(function () {
                if (isFinal($container)) {
                    render($container);
                }
            });
            observer.observe($container[0], { attributes: true, attributeFilter: ['class'] });
        }

        $container.find('input').on('change', function () {
            if (isFinal($container)) {
                render($container);
            }
        });
    }

    $(function () {
        $(CONTAINER).each(function () {
            initContainer($(this));
        });
    });
}(jQuery));
